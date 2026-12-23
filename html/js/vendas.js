const API = "http://localhost:3000/api";

let products = [];
let sales = [];
let filteredSales = [];

const $ = id => document.getElementById(id);

function money(value) {
    return Number(value || 0).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    });
}

function safe(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;",
        '"': "&quot;", "'": "&#039;"
    })[char]);
}

async function api(path, options = {}) {
    const response = await fetch(`${API}${path}`, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        }
    });

    let data;
    try {
        data = await response.json();
    } catch {
        throw new Error("O servidor retornou uma resposta inválida.");
    }

    if (!response.ok || data.success === false) {
        throw new Error(data.message || `Erro HTTP ${response.status}`);
    }

    return data;
}

function statusLabel(status) {
    return {
        completed: "Concluída",
        pending: "Pendente",
        cancelled: "Cancelada"
    }[status] || status;
}

function statusClass(status) {
    return {
        completed: "completed",
        pending: "pending",
        cancelled: "cancelled"
    }[status] || "pending";
}

function paymentLabel(value) {
    const labels = {
        PIX: "PIX",
        Dinheiro: "Dinheiro",
        credit: "Crédito",
        debit: "Débito",
        "Crédito": "Crédito",
        "Débito": "Débito"
    };
    return labels[value] || value || "Não informado";
}

function paymentClass(value) {
    const normalized = String(value || "").toLowerCase();
    if (normalized.includes("pix")) return "pix";
    if (normalized.includes("dinheiro")) return "cash";
    if (normalized.includes("cr")) return "credit";
    if (normalized.includes("d")) return "debit";
    return "pix";
}

function formatDate(value) {
    if (!value) return "—";
    const date = new Date(String(value).replace(" ", "T"));
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleDateString("pt-BR");
}

function getSaleNumber(sale) {
    return `#VD-${String(sale.id).padStart(3, "0")}`;
}

function prepareForm() {
    const productInput = $("product");
    const productGroup = productInput?.closest(".form-group");

    if (productInput && productGroup && productInput.tagName !== "SELECT") {
        const select = document.createElement("select");
        select.id = "product";
        select.required = true;
        select.innerHTML = '<option value="">Carregando produtos...</option>';
        productInput.replaceWith(select);
    }

    ["saleNumber", "saleDate"].forEach(id => {
        const element = $(id);
        if (element) {
            const group = element.closest(".form-group");
            if (group) group.remove();
        }
    });

    const price = $("unitPrice");
    if (price) {
        price.readOnly = true;
        price.placeholder = "Selecione um produto";
    }

    const status = $("saleStatus");
    if (status) {
        status.innerHTML = `
            <option value="completed">Concluída</option>
            <option value="pending">Pendente</option>
        `;
        status.value = "completed";
    }

    const payment = $("payment");
    if (payment) {
        payment.innerHTML = `
            <option value="">Selecione</option>
            <option value="PIX">PIX</option>
            <option value="Dinheiro">Dinheiro</option>
            <option value="credit">Cartão de crédito</option>
            <option value="debit">Cartão de débito</option>
        `;
    }

    const customer = $("customer");
    if (customer) customer.required = true;

    const quantity = $("quantity");
    if (quantity) {
        quantity.min = "1";
        quantity.step = "1";
        quantity.value = "1";
    }

    $("product")?.addEventListener("change", updateSelectedProduct);
    quantity?.addEventListener("input", calculateTotal);
    $("saleForm")?.addEventListener("submit", submitSale);
}

function loadProductOptions() {
    const select = $("product");
    if (!select) return;

    select.innerHTML = '<option value="">Selecione um produto</option>';

    products.forEach(product => {
        const option = document.createElement("option");
        option.value = product.id;
        option.textContent =
            `${product.name} | Estoque: ${product.quantity} | ${money(product.sale_price)}`;
        option.dataset.price = product.sale_price;
        option.dataset.stock = product.quantity;
        select.appendChild(option);
    });

    if (!products.length) {
        select.innerHTML = '<option value="">Nenhum produto cadastrado</option>';
    }
}

function updateSelectedProduct() {
    const select = $("product");
    const option = select?.selectedOptions[0];
    const price = $("unitPrice");
    const quantity = $("quantity");

    if (!option || !option.value) {
        if (price) price.value = "";
        calculateTotal();
        return;
    }

    if (price) price.value = Number(option.dataset.price || 0).toFixed(2);
    if (quantity) {
        quantity.max = option.dataset.stock || "";
        quantity.value = "1";
    }

    calculateTotal();
}

function calculateTotal() {
    const quantity = Number($("quantity")?.value || 0);
    const price = Number($("unitPrice")?.value || 0);
    const total = $("calculatedTotal");

    if (total) total.textContent = money(quantity * price);
}

function renderSales() {
    const table = $("salesTable");
    if (!table) return;

    const search = ($("searchInput")?.value || "").trim().toLowerCase();
    const statusFilter = $("statusFilter")?.value || "";

    filteredSales = sales.filter(sale => {
        const text = [
            sale.id,
            sale.customer,
            sale.products,
            sale.payment_method,
            statusLabel(sale.status)
        ].join(" ").toLowerCase();

        return text.includes(search) &&
            (!statusFilter || statusLabel(sale.status) === statusFilter);
    });

    table.innerHTML = "";

    if (!filteredSales.length) {
        table.innerHTML = `
            <tr>
                <td colspan="8" style="text-align:center;padding:30px;">
                    ${sales.length ? "Nenhuma venda encontrada com esses filtros." : "Nenhuma venda registrada ainda."}
                </td>
            </tr>
        `;
    } else {
        filteredSales.forEach(sale => {
            const row = document.createElement("tr");
            const status = statusLabel(sale.status);
            const payment = paymentLabel(sale.payment_method);
            const canCancel = sale.status !== "cancelled";

            row.innerHTML = `
                <td><strong>${getSaleNumber(sale)}</strong></td>
                <td>${safe(sale.customer || "Cliente não informado")}</td>
                <td>${safe(sale.products || "—")}</td>
                <td><span class="payment ${paymentClass(sale.payment_method)}">${safe(payment)}</span></td>
                <td>${formatDate(sale.created_at)}</td>
                <td class="amount">${money(sale.total)}</td>
                <td><span class="status ${statusClass(sale.status)}">${status}</span></td>
                <td>
                    <button class="action-btn" data-details="${sale.id}" title="Detalhes">
                        <i class="fa-regular fa-eye"></i>
                    </button>
                    ${canCancel ? `
                        <button class="action-btn" data-cancel="${sale.id}" title="Cancelar venda">
                            <i class="fa-solid fa-ban"></i>
                        </button>
                    ` : ""}
                </td>
            `;

            table.appendChild(row);
        });
    }

    const count = $("resultCount");
    if (count) {
        count.textContent = `Exibindo ${filteredSales.length} ${filteredSales.length === 1 ? "venda" : "vendas"}`;
    }

    updateStats();
}

function updateStats() {
    const valid = sales.filter(sale => sale.status !== "cancelled");
    const completed = sales.filter(sale => sale.status === "completed");
    const pending = sales.filter(sale => sale.status === "pending");

    const revenue = valid.reduce((sum, sale) => sum + Number(sale.total || 0), 0);
    const average = valid.length ? revenue / valid.length : 0;
    const paymentCount = new Set(valid.map(sale => sale.payment_method).filter(Boolean)).size;

    $("totalRevenue").textContent = money(revenue);
    $("overviewRevenue").textContent = money(revenue);
    $("totalSales").textContent = sales.length;
    $("averageTicket").textContent = money(average);
    $("completedSales").textContent = completed.length;
    $("pendingSales").textContent = pending.length;
    $("paymentMethods").textContent = paymentCount;

    const progress = document.querySelector(".progress-fill");
    if (progress) {
        const percentage = sales.length ? (completed.length / sales.length) * 100 : 0;
        progress.style.width = `${percentage}%`;
    }

    const descriptions = document.querySelectorAll(".stat-description");
    if (descriptions[0]) descriptions[0].textContent = "Vendas não canceladas";
    if (descriptions[1]) descriptions[1].textContent = "Pedidos registrados no sistema";
    if (descriptions[2]) descriptions[2].textContent = "Valor médio por venda válida";
    if (descriptions[3]) descriptions[3].textContent = "Vendas finalizadas";
}

async function loadAll() {
    try {
        const [productData, saleData] = await Promise.all([
            api("/products"),
            api("/sales")
        ]);

        products = productData.products || [];
        sales = saleData.sales || [];

        loadProductOptions();
        renderSales();
        updateSelectedProduct();
    } catch (error) {
        console.error(error);
        alert(`Não foi possível carregar as vendas: ${error.message}`);
    }
}

async function submitSale(event) {
    event.preventDefault();

    const productId = Number($("product")?.value);
    const product = products.find(item => Number(item.id) === productId);
    const quantity = Number($("quantity")?.value);
    const customer = $("customer")?.value.trim();
    const payment = $("payment")?.value;
    const status = $("saleStatus")?.value;
    const notes = $("saleNotes")?.value.trim() || null;

    if (!product || !customer || !payment) {
        alert("Preencha o cliente, produto e forma de pagamento.");
        return;
    }

    if (!Number.isInteger(quantity) || quantity < 1) {
        alert("Informe uma quantidade válida.");
        return;
    }

    if (status === "completed" && quantity > Number(product.quantity)) {
        alert(`Estoque insuficiente. Disponível: ${product.quantity} unidade(s).`);
        return;
    }

    const submitButton = $("saleForm").querySelector('[type="submit"]');
    submitButton.disabled = true;

    try {
        const result = await api("/sales", {
            method: "POST",
            body: JSON.stringify({
                customer,
                product_id: productId,
                quantity,
                unit_price: Number(product.sale_price),
                payment_method: payment,
                status,
                notes
            })
        });

        alert(`${result.message}\nVenda: #VD-${String(result.saleId).padStart(3, "0")}\nTotal: ${money(result.total)}`);

        $("saleForm").reset();
        $("quantity").value = "1";
        $("calculatedTotal").textContent = money(0);
        closeModal();

        await loadAll();
    } catch (error) {
        alert(`Não foi possível registrar a venda: ${error.message}`);
    } finally {
        submitButton.disabled = false;
    }
}

async function cancelSale(id) {
    const sale = sales.find(item => Number(item.id) === Number(id));
    if (!sale) return;

    const message = sale.status === "completed"
        ? "Essa venda será cancelada e os produtos retornarão ao estoque. Deseja continuar?"
        : "Deseja cancelar esta venda pendente?";

    if (!confirm(message)) return;

    try {
        const result = await api(`/sales/${id}/cancel`, { method: "POST" });
        alert(result.message);
        await loadAll();
    } catch (error) {
        alert(`Não foi possível cancelar: ${error.message}`);
    }
}

function showSaleDetails(id) {
    const sale = sales.find(item => Number(item.id) === Number(id));
    if (!sale) return;

    alert(
        `Detalhes da venda ${getSaleNumber(sale)}\n\n` +
        `Cliente: ${sale.customer || "Não informado"}\n` +
        `Produtos: ${sale.products || "—"}\n` +
        `Quantidade de itens: ${sale.item_count || 0}\n` +
        `Pagamento: ${paymentLabel(sale.payment_method)}\n` +
        `Data: ${formatDate(sale.created_at)}\n` +
        `Valor: ${money(sale.total)}\n` +
        `Status: ${statusLabel(sale.status)}`
    );
}

function filterSales() {
    renderSales();
}

function clearFilters() {
    $("searchInput").value = "";
    $("statusFilter").value = "";
    renderSales();
}

function openModal() {
    $("saleModal")?.classList.add("show");
    updateSelectedProduct();
}

function closeModal() {
    $("saleModal")?.classList.remove("show");
}

function toggleSidebar() {
    $("sidebar")?.classList.toggle("sidebar-open");
}

function exportCSV() {
    const rows = [
        ["Venda", "Cliente", "Produtos", "Pagamento", "Data", "Valor", "Status"],
        ...filteredSales.map(sale => [
            getSaleNumber(sale),
            sale.customer || "",
            sale.products || "",
            paymentLabel(sale.payment_method),
            formatDate(sale.created_at),
            Number(sale.total || 0).toFixed(2).replace(".", ","),
            statusLabel(sale.status)
        ])
    ];

    const csv = rows.map(row =>
        row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(";")
    ).join("\r\n");

    const blob = new Blob(["\uFEFF" + csv], {
        type: "text/csv;charset=utf-8;"
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "historico-vendas-stockmanager.csv";
    link.click();
    URL.revokeObjectURL(url);
}

document.addEventListener("click", event => {
    const details = event.target.closest("[data-details]");
    const cancel = event.target.closest("[data-cancel]");

    if (details) showSaleDetails(details.dataset.details);
    if (cancel) cancelSale(cancel.dataset.cancel);
});

document.addEventListener("DOMContentLoaded", () => {
    prepareForm();
    $("searchInput")?.addEventListener("input", filterSales);
    $("statusFilter")?.addEventListener("change", filterSales);
    loadAll();
});

window.openModal = openModal;
window.closeModal = closeModal;
window.toggleSidebar = toggleSidebar;
window.filterSales = filterSales;
window.clearFilters = clearFilters;
window.exportCSV = exportCSV;
