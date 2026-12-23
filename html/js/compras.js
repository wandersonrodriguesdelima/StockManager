const API_URL = "/api";

let purchases = [];
let products = [];
let selectedPurchase = null;

const $ = (id) => document.getElementById(id);

async function apiRequest(url, options = {}) {
    const response = await fetch(`${API_URL}${url}`, {
        headers: { "Content-Type": "application/json" },
        ...options
    });

    const data = await response.json();

    if (!response.ok || data.success === false) {
        throw new Error(data.message || "Não foi possível concluir a operação.");
    }

    return data;
}

function formatCurrency(value) {
    return Number(value || 0).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    });
}

function formatDate(value) {
    if (!value) return "-";

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "-";

    return date.toLocaleDateString("pt-BR");
}

function statusLabel(status) {
    const labels = {
        pending: "Pendente",
        partial: "Parcial",
        received: "Recebido"
    };

    return labels[status] || status;
}

async function loadProducts() {
    const data = await apiRequest("/products");
    products = data.products || [];

    const select = $("product");
    if (!select) return;

    select.innerHTML = '<option value="">Selecione um produto</option>';

    products.forEach(product => {
        const option = document.createElement("option");
        option.value = product.id;
        option.textContent = `${product.name} — ${product.sku || "Sem SKU"}`;
        select.appendChild(option);
    });

    if (products.length === 0) {
        select.innerHTML = '<option value="">Cadastre um produto primeiro</option>';
    }
}

async function loadPurchases() {
    try {
        const data = await apiRequest("/purchases");
        purchases = data.purchases || [];
        renderPurchases();
        updateStats();
    } catch (error) {
        console.error(error);
        alert("Erro ao carregar compras: " + error.message);
    }
}

function renderPurchases() {
    const table = $("purchaseTable");
    if (!table) return;

    const search = ($("searchPurchase")?.value || "").toLowerCase();
    const status = $("statusFilter")?.value || "";

    const filtered = purchases.filter(purchase => {
        const searchable = [
            purchase.id,
            purchase.supplier,
            purchase.product,
            purchase.sku
        ].join(" ").toLowerCase();

        const matchesSearch = searchable.includes(search);
        const matchesStatus = !status || status === "all" || purchase.status === status;

        return matchesSearch && matchesStatus;
    });

    if (filtered.length === 0) {
        table.innerHTML = `
            <tr>
                <td colspan="7" style="text-align:center;padding:25px;">
                    Nenhuma compra encontrada.
                </td>
            </tr>`;
        return;
    }

    table.innerHTML = filtered.map(purchase => {
        const remaining = Number(purchase.quantity) - Number(purchase.received);
        const canReceive = remaining > 0;

        return `
            <tr>
                <td>COMP-${String(purchase.id).padStart(3, "0")}</td>
                <td>${escapeHTML(purchase.supplier || "-")}</td>
                <td>${formatDate(purchase.created_at)}</td>
                <td>${formatCurrency(purchase.total)}</td>
                <td>${purchase.received}/${purchase.quantity}</td>
                <td>
                    <span class="status-badge ${purchase.status}">
                        ${statusLabel(purchase.status)}
                    </span>
                </td>
                <td>
                    ${canReceive
                        ? `<button type="button" onclick="openReceiveModal(${purchase.id})">Receber</button>`
                        : '<span>Concluída</span>'}
                </td>
            </tr>`;
    }).join("");
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

function updateStats() {
    if ($("totalOrders")) $("totalOrders").textContent = purchases.length;
    if ($("pendingOrders")) $("pendingOrders").textContent =
        purchases.filter(p => p.status === "pending").length;
    if ($("partialOrders")) $("partialOrders").textContent =
        purchases.filter(p => p.status === "partial").length;
    if ($("receivedOrders")) $("receivedOrders").textContent =
        purchases.filter(p => p.status === "received").length;
}

function updatePurchaseTotal() {
    const quantity = Number($("quantity")?.value || 0);
    const unitPrice = Number($("unitPrice")?.value || 0);
    const total = quantity * unitPrice;

    if ($("purchaseTotal")) {
        $("purchaseTotal").textContent = formatCurrency(total);
    }
}

function openPurchaseModal() {
    $("purchaseModal")?.classList.add("active");
}

function openReceiveModal(id) {
    selectedPurchase = purchases.find(p => Number(p.id) === Number(id));
    if (!selectedPurchase) return;

    const remaining = Number(selectedPurchase.quantity) - Number(selectedPurchase.received);

    $("receivePurchaseId").value = selectedPurchase.id;
    $("receivedQuantity").value = "";
    $("receivedQuantity").min = 1;
    $("receivedQuantity").max = remaining;

    if ($("receiveSummary")) {
        $("receiveSummary").textContent =
            `${selectedPurchase.product}: ${remaining} unidade(s) ainda aguardando recebimento.`;
    }

    $("receiveModal")?.classList.add("active");
}

function closeModal(id) {
    $(id)?.classList.remove("active");
}

async function registerPurchase(event) {
    event.preventDefault();

    const payload = {
        supplier: $("supplier").value.trim(),
        product_id: Number($("product").value),
        quantity: Number($("quantity").value),
        unit_cost: Number($("unitPrice").value),
        expected_date: $("deliveryDate").value || null
    };

    if (!payload.product_id) {
        alert("Selecione um produto cadastrado.");
        return;
    }

    try {
        await apiRequest("/purchases", {
            method: "POST",
            body: JSON.stringify(payload)
        });

        alert("Compra registrada com sucesso!");
        $("purchaseForm").reset();
        updatePurchaseTotal();
        closeModal("purchaseModal");

        await loadPurchases();
    } catch (error) {
        alert("Erro ao registrar compra: " + error.message);
    }
}

async function registerReceipt(event) {
    event.preventDefault();

    const id = Number($("receivePurchaseId").value);
    const quantity = Number($("receivedQuantity").value);

    if (!Number.isInteger(quantity) || quantity <= 0) {
        alert("Informe uma quantidade válida.");
        return;
    }

    try {
        await apiRequest(`/purchases/${id}/receive`, {
            method: "POST",
            body: JSON.stringify({ quantity })
        });

        alert("Recebimento registrado! O estoque foi atualizado.");
        closeModal("receiveModal");

        await Promise.all([loadPurchases(), loadProducts()]);
    } catch (error) {
        alert("Erro no recebimento: " + error.message);
    }
}

document.addEventListener("DOMContentLoaded", async () => {
    $("purchaseForm")?.addEventListener("submit", registerPurchase);
    $("receiveForm")?.addEventListener("submit", registerReceipt);

    $("searchPurchase")?.addEventListener("input", renderPurchases);
    $("statusFilter")?.addEventListener("change", renderPurchases);

    $("quantity")?.addEventListener("input", updatePurchaseTotal);
    $("unitPrice")?.addEventListener("input", updatePurchaseTotal);

    try {
        await Promise.all([loadProducts(), loadPurchases()]);
    } catch (error) {
        console.error(error);
        alert("Não foi possível carregar os dados da tela Compras: " + error.message);
    }
});

window.openPurchaseModal = openPurchaseModal;
window.openReceiveModal = openReceiveModal;
window.closeModal = closeModal;