package terrashare.actores;

/** Cuentas de prueba de Clerk con las que se inicia sesión. */
public enum Persona {
    INTERESADO("Bob", "terra.bob+clerk_test@example.com"),
    DUENO("Marta", "terra.marta+clerk_test@example.com"),
    VECINA("Alice", "terra.alice+clerk_test@example.com"),
    ADMINISTRADORA("Vero", "terra.admin+clerk_test@example.com");

    public final String nombre;
    public final String correo;

    Persona(String nombre, String correo) {
        this.nombre = nombre;
        this.correo = correo;
    }
}
