import { createFileRoute } from "@tanstack/react-router";
import AppLayout from "../components/AppLayout";
import CatalogPage from "../pages/CatalogPage";

export const Route = createFileRoute("/catalog")({
  component: () => (
    <AppLayout backTo="/dashboard">
      <CatalogPage />
    </AppLayout>
  ),
});
