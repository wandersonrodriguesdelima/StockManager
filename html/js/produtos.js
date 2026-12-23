const API = "/api/products";

const $ = id => document.getElementById(id);

const searchInput = $("searchInput");
const categoryFilter = $("categoryFilter");
const statusFilter = $("statusFilter");
const productTable = $("productTable");
const emptyState = $("emptyState");
const paginationInfo = $("paginationInfo");
const modal = $("productModal");
const form = $("productForm");

let products = [];

const icons = {
    "Processadores": "fa-microchip",
    "Placas de vídeo": "fa-display",
    "Memórias RAM": "fa-memory",
    "Armazenamento": "fa-hard-drive",
    "Periféricos": "fa-keyboard"
};

function money(value) {
    return Number(value || 0).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    });
}

function getStatus(product) {
    const quantity = Number(product.quantity);
    const minimum = Number(product.minimum_stock ?? 5);

    if (quantity <= 0) {
        return { text: "Sem estoque", className: "empty" };
    }

    if (quantity <= minimum) {
        return { text: "Estoque baixo", className: "low" };
    }

    return { text: "Disponível", className: "available" };
}

function createCell(text, className = "") {
    const cell = document.createElement("td");
    cell.textContent = text;
    if (className) cell.className = className;
    return cell;
}

function renderProducts() {
    const search = searchInput.value.toLowerCase().trim();
    const category = categoryFilter.value;
    const status = statusFilter.value;

    const filtered = products.filter(product => {
        const productStatus = getStatus(product).text;

        const matchesSearch =
            `${product.name} ${product.sku} ${product.category}`
                .toLowerCase().includes(search);

        const matchesCategory =
            !category || product.category === category;

        const matchesStatus =
            !status || productStatus === status;

        return matchesSearch && matchesCategory && matchesStatus;
    });

    productTable.replaceChildren();

    filtered.forEach(product => {
        const statusInfo = getStatus(product);
        const row = document.createElement("tr");

        row.dataset.id = product.id;
        row.dataset.category = product.category;
        row.dataset.status = statusInfo.text;

        const infoCell = document.createElement("td");
        const info = document.createElement("div");
        info.className = "product-info";

        const image = document.createElement("div");
        image.className = "product-image blue-product";

        const icon = document.createElement("i");
        icon.className = `fa-solid ${icons[product.category] || "fa-box"}`;
        image.appendChild(icon);

        const description = document.createElement("div");
        const name = document.createElement("strong");
        name.textContent = product.name;

        const subtitle = document.createElement("small");
        subtitle.textContent = product.category;

        description.append(name, subtitle);
        info.append(image, description);
        infoCell.appendChild(info);

        const codeCell = createCell(product.sku);
        codeCell.innerHTML = `<span class="product-code"></span>`;
        codeCell.querySelector("span").textContent = product.sku;

        const categoryCell = createCell(product.category);
        const priceCell = createCell(money(product.sale_price), "price");
        const quantityCell = createCell(`${product.quantity} un.`);

        const statusCell = document.createElement("td");
        const statusBadge = document.createElement("span");
        statusBadge.className = `status ${statusInfo.className}`;
        statusBadge.textContent = statusInfo.text;
        statusCell.appendChild(statusBadge);

        const actionsCell = document.createElement("td");
        const actions = document.createElement("div");
        actions.className = "action-buttons";

        const edit = document.createElement("button");
        edit.className = "action-btn edit-btn";
        edit.title = "Editar";
        edit.dataset.id = product.id;
        edit.innerHTML = '<i class="fa-solid fa-pen"></i>';

        const remove = document.createElement("button");
        remove.className = "action-btn delete-btn";
        remove.title = "Excluir";
        remove.dataset.id = product.id;
        remove.innerHTML = '<i class="fa-regular fa-trash-can"></i>';

        actions.append(edit, remove);
        actionsCell.appendChild(actions);

        row.append(
            infoCell,
            codeCell,
            categoryCell,
            priceCell,
            quantityCell,
            statusCell,
            actionsCell
        );

        productTable.appendChild(row);
    });

    emptyState.hidden = filtered.length !== 0;
    paginationInfo.textContent =
        `Mostrando ${filtered.length} de ${products.length} produto(s)`;

    updateStats();
}

function updateStats() {
    $("totalProducts").textContent = products.length;

    $("availableProducts").textContent =
        products.filter(p => getStatus(p).text === "Disponível").length;

    $("lowStockProducts").textContent =
        products.filter(p => getStatus(p).text === "Estoque baixo").length;

    $("outOfStockProducts").textContent =
        products.filter(p => getStatus(p).text === "Sem estoque").length;
}

async function loadProducts() {
    try {
        const response = await fetch(API);
        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(result.message || "Não foi possível carregar os produtos.");
        }

        products = result.products || [];
        renderProducts();
    } catch (error) {
        console.error(error);
        alert("Erro ao carregar produtos. Confira se o servidor está ativo.");
    }
}

function openModal() {
    form.reset();
    delete form.dataset.editingId;
    modal.classList.add("show");
    $("productName").focus();
}

function closeModal() {
    modal.classList.remove("show");
    form.reset();
    delete form.dataset.editingId;
}

$("addProductBtn").addEventListener("click", openModal);
$("closeModal").addEventListener("click", closeModal);
$("cancelModal").addEventListener("click", closeModal);

modal.addEventListener("click", event => {
    if (event.target === modal) closeModal();
});

form.addEventListener("submit", async event => {
    event.preventDefault();

    const editingId = form.dataset.editingId;

    const product = {
        name: $("productName").value.trim(),
        sku: $("productCode").value.trim(),
        category: $("productCategory").value,
        purchase_price: editingId
            ? Number(products.find(p => String(p.id) === editingId)?.purchase_price || 0)
            : 0,
        sale_price: Number($("productPrice").value),
        quantity: Number($("productQuantity").value),
        minimum_stock: editingId
            ? Number(products.find(p => String(p.id) === editingId)?.minimum_stock ?? 5)
            : 5
    };

    if (
        !product.name ||
        !product.sku ||
        !product.category ||
        !Number.isFinite(product.sale_price) ||
        !Number.isInteger(product.quantity) ||
        product.sale_price < 0 ||
        product.quantity < 0
    ) {
        alert("Confira os dados preenchidos.");
        return;
    }

    try {
        const response = await fetch(
            editingId ? `${API}/${editingId}` : API,
            {
                method: editingId ? "PUT" : "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(product)
            }
        );

        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(result.message || "Não foi possível salvar o produto.");
        }

        closeModal();
        await loadProducts();
        alert(editingId ? "Produto atualizado com sucesso!" : "Produto cadastrado com sucesso!");
    } catch (error) {
        alert(error.message);
    }
});

productTable.addEventListener("click", async event => {
    const editButton = event.target.closest(".edit-btn");
    const deleteButton = event.target.closest(".delete-btn");

    if (editButton) {
        const product = products.find(p => String(p.id) === editButton.dataset.id);
        if (!product) return;

        $("productName").value = product.name;
        $("productCode").value = product.sku;
        $("productCategory").value = product.category;
        $("productPrice").value = product.sale_price;
        $("productQuantity").value = product.quantity;

        form.dataset.editingId = product.id;
        modal.classList.add("show");
        $("productName").focus();
    }

    if (deleteButton) {
        const id = deleteButton.dataset.id;
        const product = products.find(p => String(p.id) === id);

        if (!product) return;

        if (!confirm(`Deseja excluir o produto "${product.name}"?`)) return;

        try {
            const response = await fetch(`${API}/${id}`, {
                method: "DELETE"
            });

            const result = await response.json();

            if (!response.ok || !result.success) {
                throw new Error(result.message || "Não foi possível excluir o produto.");
            }

            await loadProducts();
            alert("Produto excluído com sucesso!");
        } catch (error) {
            alert(error.message);
        }
    }
});

searchInput.addEventListener("input", renderProducts);
categoryFilter.addEventListener("change", renderProducts);
statusFilter.addEventListener("change", renderProducts);

$("mobileMenu").addEventListener("click", () => {
    $("sidebar").classList.toggle("open");
});

$("exportBtn").addEventListener("click", () => {
    const search = searchInput.value.toLowerCase().trim();
    const category = categoryFilter.value;
    const status = statusFilter.value;

    const filtered = products.filter(product => {
        const productStatus = getStatus(product).text;

        return (
            `${product.name} ${product.sku} ${product.category}`
                .toLowerCase().includes(search) &&
            (!category || product.category === category) &&
            (!status || productStatus === status)
        );
    });

    const data = [
        ["Produto", "Código", "Categoria", "Preço", "Estoque", "Status"],
        ...filtered.map(product => [
            product.name,
            product.sku,
            product.category,
            money(product.sale_price),
            product.quantity,
            getStatus(product).text
        ])
    ];

    const csv = "\uFEFF" + data.map(line =>
        line.map(value => `"${String(value).replace(/"/g, '""')}"`).join(";")
    ).join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "stockmanager-produtos.csv";
    link.click();

    URL.revokeObjectURL(url);
});

loadProducts();