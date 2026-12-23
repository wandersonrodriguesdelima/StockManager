const API = "http://localhost:3000/api";

const table = document.getElementById("movementTable");
const searchInput = document.getElementById("searchInput");
const typeFilter = document.getElementById("typeFilter");
const reasonFilter = document.getElementById("reasonFilter");
const modal = document.getElementById("movementModal");
const form = document.getElementById("movementForm");

let movements = [];
let products = [];

const normalize = value => String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

const typeLabel = type => {
    if (["purchase", "entry", "return", "adjustment_in"].includes(type)) return "Entrada";
    if (["sale", "exit", "loss", "adjustment_out"].includes(type)) return "Saída";
    return type || "Outro";
};

const reasonLabel = movement => {
    if (movement.reason) return movement.reason;

    const reasons = {
        purchase: "Compra",
        sale: "Venda",
        return: "Devolução",
        loss: "Perda",
        entry: "Ajuste",
        exit: "Ajuste",
        adjustment_in: "Ajuste",
        adjustment_out: "Ajuste"
    };

    return reasons[movement.type] || movement.description || "Ajuste";
};

async function api(url, options = {}) {
    const response = await fetch(`${API}${url}`, {
        headers: { "Content-Type": "application/json" },
        ...options
    });

    const data = await response.json();

    if (!response.ok || data.success === false) {
        throw new Error(data.message || "Erro na comunicação com o servidor.");
    }

    return data;
}

function showError(message) {
    alert(message);
}

function formatDate(value) {
    if (!value) return "-";

    const date = new Date(String(value).replace(" ", "T") + (String(value).includes("Z") ? "" : ""));

    if (Number.isNaN(date.getTime())) return value;

    return date.toLocaleDateString("pt-BR");
}

function formatTime(value) {
    if (!value) return "";

    const date = new Date(String(value).replace(" ", "T"));

    if (Number.isNaN(date.getTime())) return "";

    return date.toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit"
    });
}

function setupFilters() {
    const typeOptions = [
        ["", "Todos os tipos"],
        ["Entrada", "Entrada"],
        ["Saída", "Saída"]
    ];

    typeFilter.replaceChildren();

    typeOptions.forEach(([value, label]) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        typeFilter.appendChild(option);
    });

    const reasonOptions = [
        ["", "Todos os motivos"],
        ["Compra", "Compra"],
        ["Venda", "Venda"],
        ["Devolução", "Devolução"],
        ["Ajuste", "Ajuste"],
        ["Perda", "Perda"]
    ];

    reasonFilter.replaceChildren();

    reasonOptions.forEach(([value, label]) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        reasonFilter.appendChild(option);
    });

    const movementType = document.getElementById("movementType");
    movementType.replaceChildren();

    [
        ["", "Selecione"],
        ["entry", "Entrada"],
        ["exit", "Saída"]
    ].forEach(([value, label]) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        movementType.appendChild(option);
    });

    const movementReason = document.getElementById("movementReason");
    movementReason.replaceChildren();

    [
        ["", "Selecione"],
        ["Devolução", "Devolução"],
        ["Ajuste", "Ajuste"],
        ["Perda", "Perda"]
    ].forEach(([value, label]) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        movementReason.appendChild(option);
    });
}

async function loadProducts() {
    const data = await api("/products");
    products = data.products || [];

    const select = document.getElementById("movementProduct");
    select.replaceChildren();

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Selecione um produto";
    select.appendChild(placeholder);

    products.forEach(product => {
        const option = document.createElement("option");
        option.value = product.id;
        option.textContent = `${product.name} (${product.sku}) — Estoque: ${product.quantity}`;
        select.appendChild(option);
    });
}

async function loadMovements() {
    const [data, summaryData] = await Promise.all([
        api("/movements"),
        api("/movements/summary")
    ]);

    movements = data.movements || [];

    renderMovements();
    updateStats(summaryData.summary);
}

function createCell(content, className) {
    const cell = document.createElement("td");

    if (className) {
        const element = document.createElement("span");
        element.className = className;
        element.textContent = content;
        cell.appendChild(element);
    } else {
        cell.textContent = content;
    }

    return cell;
}

function renderMovements() {
    table.replaceChildren();

    const search = normalize(searchInput.value);
    const selectedType = normalize(typeFilter.value);
    const selectedReason = normalize(reasonFilter.value);

    const filtered = movements.filter(movement => {
        const type = typeLabel(movement.type);
        const reason = reasonLabel(movement);

        const searchable = normalize([
            movement.id,
            movement.product,
            movement.sku,
            movement.responsible,
            movement.description,
            reason
        ].join(" "));

        return searchable.includes(search) &&
            (!selectedType || normalize(type) === selectedType) &&
            (!selectedReason || normalize(reason) === selectedReason);
    });

    filtered.forEach(movement => {
        const type = typeLabel(movement.type);
        const reason = reasonLabel(movement);
        const isEntry = type === "Entrada";

        const row = document.createElement("tr");
        row.dataset.type = type;
        row.dataset.reason = reason;

        const code = document.createElement("span");
        code.className = "movement-code";
        code.textContent = `MOV-${String(movement.id).padStart(3, "0")}`;

        const productInfo = document.createElement("div");
        productInfo.className = "product-info";

        const productIcon = document.createElement("div");
        productIcon.className = "product-icon blue-product";

        const icon = document.createElement("i");
        icon.className = "fa-solid fa-box";
        productIcon.appendChild(icon);

        const details = document.createElement("div");
        const productName = document.createElement("strong");
        productName.textContent = movement.product || "Produto removido";

        const sku = document.createElement("small");
        sku.textContent = movement.sku || "-";

        details.append(productName, sku);
        productInfo.append(productIcon, details);

        const typeBadge = document.createElement("span");
        typeBadge.className = `type-badge ${isEntry ? "entry" : "exit"}`;

        const typeIcon = document.createElement("i");
        typeIcon.className = `fa-solid ${isEntry ? "fa-arrow-down" : "fa-arrow-up"}`;

        typeBadge.append(typeIcon, document.createTextNode(` ${type}`));

        const quantity = document.createElement("strong");
        quantity.className = `quantity ${isEntry ? "positive-quantity" : "negative-quantity"}`;
        quantity.textContent = `${isEntry ? "+" : "-"} ${movement.quantity} un.`;

        const responsible = document.createElement("span");
        responsible.className = "responsible";
        responsible.textContent = movement.responsible || "Sistema";

        const dateCell = document.createElement("td");
        dateCell.appendChild(document.createTextNode(formatDate(movement.created_at)));

        const time = document.createElement("small");
        time.className = "time";
        time.textContent = formatTime(movement.created_at);
        dateCell.appendChild(time);

        row.append(
            createCell(code.textContent, "movement-code"),
            createCell("", ""),
            createCell(typeBadge, ""),
            createCell(quantity, ""),
            createCell(reason, ""),
            createCell(responsible, ""),
            dateCell
        );

        row.children[1].replaceChildren(productInfo);
        row.children[2].replaceChildren(typeBadge);
        row.children[3].replaceChildren(quantity);
        row.children[5].replaceChildren(responsible);

        table.appendChild(row);
    });

    document.getElementById("emptyState").hidden = filtered.length > 0;
    document.getElementById("paginationInfo").textContent =
        `Mostrando ${filtered.length} movimentações`;

    const pagination = document.querySelector(".pagination-buttons");
    if (pagination) pagination.hidden = true;
}

function updateStats(summary) {
    document.getElementById("totalMovements").textContent = summary.total;
    document.getElementById("totalEntries").textContent = `+ ${summary.entries}`;
    document.getElementById("totalExits").textContent = `- ${summary.exits}`;

    const balance = Number(summary.balance || 0);
    document.getElementById("netBalance").textContent =
        `${balance >= 0 ? "+ " : "- "}${Math.abs(balance)}`;

    const lines = document.querySelectorAll(".movement-summary .summary-line");
    const tracks = document.querySelectorAll(".movement-summary .progress-fill");

    const total = Number(summary.entries || 0) + Number(summary.exits || 0);
    const entryPercent = total ? (summary.entries / total) * 100 : 0;
    const exitPercent = total ? (summary.exits / total) * 100 : 0;

    if (lines[0]) {
        lines[0].querySelector(".summary-description span:last-child").textContent =
            `${summary.entries} unidades`;
        lines[0].querySelector(".summary-percent").textContent =
            `${entryPercent.toFixed(1).replace(".", ",")}%`;
    }

    if (lines[1]) {
        lines[1].querySelector(".summary-description span:last-child").textContent =
            `${summary.exits} unidades`;
        lines[1].querySelector(".summary-percent").textContent =
            `${exitPercent.toFixed(1).replace(".", ",")}%`;
    }

    if (tracks[0]) tracks[0].style.width = `${entryPercent}%`;
    if (tracks[1]) tracks[1].style.width = `${exitPercent}%`;

    const balanceValue = document.querySelector(".balance-value");
    if (balanceValue) {
        balanceValue.replaceChildren(
            document.createTextNode(`${balance >= 0 ? "+" : "-"}${Math.abs(balance)} `)
        );

        const unit = document.createElement("span");
        unit.textContent = "unidades";
        balanceValue.appendChild(unit);
    }

    const description = document.querySelector(".balance-description");
    if (description) {
        description.textContent = balance >= 0
            ? "Mais produtos entraram do que saíram."
            : "Mais produtos saíram do que entraram.";
    }
}

function openModal() {
    modal.classList.add("show");
    document.getElementById("movementProduct").focus();
}

function closeModal() {
    modal.classList.remove("show");
}

async function submitMovement(event) {
    event.preventDefault();

    const productId = Number(document.getElementById("movementProduct").value);
    const type = document.getElementById("movementType").value;
    const quantity = Number(document.getElementById("movementQuantity").value);
    const reason = document.getElementById("movementReason").value;
    const responsible = document.getElementById("movementResponsible").value.trim();
    const notes = document.getElementById("movementNotes").value.trim();

    if (!productId || !type || !reason || !responsible ||
        !Number.isInteger(quantity) || quantity < 1) {
        return showError("Confira os dados da movimentação.");
    }

    if (reason === "Perda" && type !== "exit") {
        return showError("Uma perda deve ser registrada como saída.");
    }

    if (reason === "Devolução" && type !== "entry") {
        return showError("Uma devolução deve ser registrada como entrada.");
    }

    if (reason === "Ajuste" && !["entry", "exit"].includes(type)) {
        return showError("Tipo de ajuste inválido.");
    }

    try {
        await api("/movements", {
            method: "POST",
            body: JSON.stringify({
                product_id: productId,
                type,
                quantity,
                reason,
                responsible,
                notes
            })
        });

        form.reset();
        closeModal();

        await Promise.all([loadProducts(), loadMovements()]);

        alert("Movimentação registrada e estoque atualizado!");
    } catch (error) {
        showError(error.message);
    }
}

function exportCSV() {
    const rows = [...table.querySelectorAll("tr:not([hidden])")];

    const data = [
        ["Código", "Produto", "SKU", "Tipo", "Quantidade", "Motivo", "Responsável", "Data"],
        ...rows.map(row => [
            row.cells[0].innerText,
            row.cells[1].innerText.replace(/\n/g, " "),
            row.cells[1].querySelector("small")?.textContent || "",
            row.cells[2].innerText,
            row.cells[3].innerText,
            row.cells[4].innerText,
            row.cells[5].innerText,
            row.cells[6].innerText.replace(/\n/g, " ")
        ])
    ];

    const csv = "\uFEFF" + data.map(line =>
        line.map(value => `"${String(value).replace(/"/g, '""')}"`).join(";")
    ).join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "stockmanager-movimentacoes.csv";
    link.click();

    URL.revokeObjectURL(url);
}

document.getElementById("newMovementBtn").addEventListener("click", openModal);
document.getElementById("closeModal").addEventListener("click", closeModal);
document.getElementById("cancelModal").addEventListener("click", closeModal);

modal.addEventListener("click", event => {
    if (event.target === modal) closeModal();
});

form.addEventListener("submit", submitMovement);

searchInput.addEventListener("input", renderMovements);
typeFilter.addEventListener("change", renderMovements);
reasonFilter.addEventListener("change", renderMovements);

document.getElementById("exportBtn").addEventListener("click", exportCSV);

document.getElementById("mobileMenu").addEventListener("click", () => {
    document.getElementById("sidebar").classList.toggle("open");
});

async function initializeMovementsPage() {
    try {
        setupFilters();
        await Promise.all([loadProducts(), loadMovements()]);
        console.log("StockManager: movimentações conectadas à API.");
    } catch (error) {
        console.error(error);
        showError(`Não foi possível carregar as movimentações: ${error.message}`);
    }
}

initializeMovementsPage();
