import { Hono } from "hono";
import { CreateChatSchema, CreateChatMessageSchema } from "@terrashare/shared";

import { env } from "../config/env";
import { failure, success } from "../lib/api-response";
import { validateBody } from "../lib/validate";
import { canReadChat } from "../lib/auth-helpers";
import { requireAuth } from "../middleware/require-auth";
import { createAuditEvent } from "../store/audit";
import { visiblePhone } from "../lib/contact-visibility";
import { getStore } from "../store/in-memory-db";
import { Chat, ChatMessage, Land, RentalRequest, User } from "../db/schemas";
import type { AppEnv } from "../types";

function isParticipant(chat: { participants: { userId: string }[] }, userId: string) {
  return chat.participants.some((participant) => participant.userId === userId);
}

const ROLE_FALLBACK: Record<string, string> = {
  owner: "Propietario",
  tenant: "Interesado",
  admin: "Administrador",
};

/** Resuelve el nombre visible de un usuario desde el store en memoria o Mongo. */
async function resolveDisplayName(userId: string, role: string): Promise<string> {
  const store = getStore();
  const inMemory = store.users.get(userId);
  if (inMemory?.profile?.fullName) return inMemory.profile.fullName;
  const inMongo = await User.findOne({ clerkUserId: userId }).lean();
  return inMongo?.profile?.fullName ?? ROLE_FALLBACK[role] ?? "Usuario";
}

export const chatRoutes = new Hono<AppEnv>();

chatRoutes.get("/chats", requireAuth, async (c) => {
  const authUser = c.get("authUser");

  const query = authUser.role === "admin"
    ? {}
    : { "participants.userId": authUser.id };

  const chats = await Chat.find(query).lean();
  const store = getStore();

  // Enriquecimiento para la bandeja: interlocutor, terreno y último mensaje.
  const enriched = await Promise.all(
    chats.map(async (chat) => {
      const other =
        chat.participants.find((p) => p.userId !== authUser.id) ?? chat.participants[0];

      const [displayName, lastMsg] = await Promise.all([
        other ? resolveDisplayName(other.userId, other.role) : Promise.resolve("Usuario"),
        ChatMessage.find({ chatId: chat.id }).sort({ createdAt: -1 }).limit(1).lean(),
      ]);

      let landTitle: string | undefined;
      if (chat.landId) {
        const landInMemory = store.lands.get(chat.landId);
        landTitle = landInMemory?.title ?? (await Land.findOne({ id: chat.landId }).lean())?.title;
      }

      const last = lastMsg[0];
      return {
        ...chat,
        otherParticipant: other
          ? { userId: other.userId, role: other.role, displayName }
          : undefined,
        landTitle,
        lastMessage: last
          ? { text: last.text, senderId: last.senderId, createdAt: last.createdAt }
          : undefined,
        unread: Boolean(last && last.senderId !== authUser.id),
      };
    }),
  );

  // Primero la conversación con el mensaje más reciente.
  const lastActivity = (chat: (typeof enriched)[number]) =>
    new Date(chat.lastMessage?.createdAt ?? chat.createdAt).getTime();
  enriched.sort((a, b) => lastActivity(b) - lastActivity(a));

  return success(c, enriched);
});

chatRoutes.post("/chats", requireAuth, async (c) => {
  const authUser = c.get("authUser");
  const parsed = await validateBody(c, CreateChatSchema);
  if (!parsed.success) return parsed.response;
  const body = parsed.data;

  if (!body.participants.some((participant) => participant.userId === authUser.id)) {
    return failure(c, 403, "FORBIDDEN", "Current user must be part of chat participants");
  }

  const request = body.rentalRequestId
    ? await RentalRequest.findOne({ id: body.rentalRequestId }).lean()
    : null;
  if (body.rentalRequestId && !request) {
    return failure(c, 404, "NOT_FOUND", "Rental request not found");
  }

  const landId = request?.landId ?? body.landId;
  const land = landId ? await Land.findOne({ id: landId }).lean() : null;
  if (landId && !land) {
    return failure(c, 404, "NOT_FOUND", "Land not found");
  }

  // El chat de una solicitud es solo de sus dos partes, sin importar qué
  // participantes envíe el cliente.
  if (request && land) {
    const parties = [
      { userId: request.tenantId, role: "tenant" as const },
      { userId: land.ownerId, role: "owner" as const },
    ];
    if (!isParticipant({ participants: parties }, authUser.id)) {
      return failure(c, 403, "FORBIDDEN", "Not allowed to open a chat for this rental request");
    }
    const outsider = body.participants.some(
      (p) => !parties.some((party) => party.userId === p.userId && party.role === p.role),
    );
    if (outsider || (body.landId && body.landId !== request.landId)) {
      return failure(c, 422, "BUSINESS_RULE_VIOLATION", "Chat does not match the rental request");
    }
    body.participants = parties;
  }

  // Un dueño no puede abrir un chat como interesado sobre su propio terreno:
  // acababa hablando consigo mismo. La regla mira el rol a propósito,
  // para no estorbar al dueño que escribe como `owner` a un interesado.
  //
  // Las solicitudes de alquiler y las visitas ya lo impedían; el chat era el
  // único de los tres caminos que quedaba abierto.
  const opensAsTenant = body.participants.some(
    (participant) => participant.userId === authUser.id && participant.role === "tenant",
  );
  if (land && opensAsTenant && land.ownerId === authUser.id) {
    return failure(
      c,
      422,
      "BUSINESS_RULE_VIOLATION",
      "Owner cannot open a chat as tenant on own land",
    );
  }

  // El rol `owner` da acceso al teléfono de esa persona (`external-contact`), así
  // que solo vale para el dueño real del terreno, no para quien diga el cliente.
  const realOwnerId = land?.ownerId ?? authUser.id;
  if (body.participants.some((p) => p.role === "owner" && p.userId !== realOwnerId)) {
    return failure(c, 422, "BUSINESS_RULE_VIOLATION", "Owner participant must own the land");
  }

  // El dueño entra siempre en los chats de su terreno. La web solo envía al
  // interesado, así que sin esto el mensaje no le llegaba nunca.
  const participants = [...body.participants];
  if (land && !participants.some((p) => p.userId === land.ownerId)) {
    participants.push({ userId: land.ownerId, role: "owner" });
  }

  // Preguntar otra vez por el mismo terreno, o abrir de nuevo el chat de una
  // solicitud, continúa la conversación abierta.
  if (land && (request || opensAsTenant)) {
    const existing = await Chat.findOne({
      landId: land.id,
      ...(request && { rentalRequestId: request.id }),
      status: "active",
      "participants.userId": { $all: participants.map((p) => p.userId) },
      participants: { $size: participants.length },
    })
      // El del terreno, sin solicitud, va primero.
      .sort({ rentalRequestId: 1 })
      .lean();
    if (existing) return success(c, existing);
  }

  const chat = await Chat.create({
    id: `chat_${crypto.randomUUID()}`,
    landId,
    rentalRequestId: request?.id,
    participants,
    status: "active",
  });

  await createAuditEvent({
    actor: authUser,
    entity: "chat",
    action: "created",
    entityId: chat.id,
    metadata: {
      participants: chat.participants,
      landId: chat.landId,
      rentalRequestId: chat.rentalRequestId,
    },
  });

  return success(c, chat, 201);
});

chatRoutes.get("/chats/:chatId/messages", requireAuth, async (c) => {
  const authUser = c.get("authUser");
  const chatId = c.req.param("chatId");

  const chat = await Chat.findOne({ id: chatId }).lean();
  if (!chat) {
    return failure(c, 404, "NOT_FOUND", "Chat not found");
  }

  if (!canReadChat(authUser, chat)) {
    return failure(c, 403, "FORBIDDEN", "Not allowed to access this chat");
  }

  const messages = await ChatMessage.find({ chatId: chat.id }).sort({ createdAt: 1 }).lean();
  return success(c, messages);
});

chatRoutes.post("/chats/:chatId/messages", requireAuth, async (c) => {
  const authUser = c.get("authUser");
  const chatId = c.req.param("chatId");

  const chat = await Chat.findOne({ id: chatId }).lean();
  if (!chat) {
    return failure(c, 404, "NOT_FOUND", "Chat not found");
  }

  if (!canReadChat(authUser, chat)) {
    return failure(c, 403, "FORBIDDEN", "Not allowed to send messages in this chat");
  }

  const parsed = await validateBody(c, CreateChatMessageSchema);
  if (!parsed.success) return parsed.response;
  const text = parsed.data.text.trim();
  if (!text) {
    return failure(c, 400, "VALIDATION_ERROR", "Message text is required");
  }

  const message = await ChatMessage.create({
    id: `msg_${crypto.randomUUID()}`,
    chatId: chat.id,
    senderId: authUser.id,
    text,
  });

  await createAuditEvent({
    actor: authUser,
    entity: "chat",
    action: "updated",
    entityId: chat.id,
    metadata: {
      messageId: message.id,
    },
  });

  return success(c, message, 201);
});

chatRoutes.get("/chats/:chatId/external-contact", requireAuth, async (c) => {
  const authUser = c.get("authUser");
  const chatId = c.req.param("chatId");

  const chat = await Chat.findOne({ id: chatId }).lean();
  if (!chat) {
    return failure(c, 404, "NOT_FOUND", "Chat not found");
  }

  if (!canReadChat(authUser, chat)) {
    return failure(c, 403, "FORBIDDEN", "Not allowed to view external contact for this chat");
  }

  if (!env.whatsappContactEnabled) {
    return success(c, { whatsappEnabled: false });
  }

  const ownerParticipant = chat.participants.find((participant) => participant.role === "owner");
  const ownerId = ownerParticipant?.userId;

  // Resolve the owner's real contact details from the in-memory store (dev /
  // runtime cache) or Mongo, instead of a hardcoded placeholder.
  const store = getStore();
  const ownerInMemory = ownerId ? store.users.get(ownerId) : undefined;
  const ownerInMongo = ownerId ? await User.findOne({ clerkUserId: ownerId }).lean() : null;
  const phone = visiblePhone(
    {
      phone: ownerInMemory?.profile?.phone ?? ownerInMongo?.profile?.phone,
      showPhone: ownerInMemory?.profile?.showPhone ?? ownerInMongo?.profile?.showPhone,
    },
    ownerId === authUser.id,
  );
  const displayName =
    ownerInMemory?.profile?.fullName ?? ownerInMongo?.profile?.fullName ?? ownerId ?? "Propietario";

  return success(c, {
    whatsappEnabled: true,
    contact: {
      phone,
      displayName,
      available: Boolean(phone),
    },
  });
});
