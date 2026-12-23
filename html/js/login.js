const loginForm = document.getElementById("loginForm");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const loginButton = document.getElementById("loginButton");
const loginMessage = document.getElementById("loginMessage");
const togglePassword = document.getElementById("togglePassword");

togglePassword.addEventListener("click", () => {
    const showingPassword = passwordInput.type === "text";

    passwordInput.type = showingPassword ? "password" : "text";
    togglePassword.textContent = showingPassword ? "Mostrar" : "Ocultar";
    togglePassword.setAttribute(
        "aria-label",
        showingPassword ? "Mostrar senha" : "Ocultar senha"
    );
});

function showMessage(message) {
    loginMessage.textContent = message;
    loginMessage.classList.add("visible");
}

loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    loginMessage.textContent = "";
    loginMessage.classList.remove("visible");

    loginButton.disabled = true;
    loginButton.textContent = "Verificando acesso...";

    try {
        const response = await fetch("/api/auth/login", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            credentials: "same-origin",
            body: JSON.stringify({
                email: emailInput.value.trim(),
                password: passwordInput.value
            })
        });

        const result = await response.json();

        if (!response.ok) {
            showMessage(result.message || "Não foi possível entrar.");
            return;
        }

        window.location.replace("/html/index.html");
    } catch (error) {
        console.error("Erro ao realizar login:", error);
        showMessage("Não foi possível conectar ao servidor. Tente novamente.");
    } finally {
        loginButton.disabled = false;
        loginButton.innerHTML = 'Entrar no sistema <span aria-hidden="true">→</span>';
    }
});
