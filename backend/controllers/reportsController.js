const { db } = require("../database/database");

function getReports(req, res) {
    const days = Math.min(
        Math.max(Number(req.query.days) || 30, 1),
        365
    );

    const dateFilter = `datetime('now', '-' || ? || ' days')`;

    const queries = [
        `SELECT
            COALESCE(SUM(CASE WHEN status = 'completed' THEN total ELSE 0 END), 0) AS revenue,
            COUNT(CASE WHEN status = 'completed' THEN 1 END) AS completed_sales,
            COUNT(CASE WHEN status = 'pending' THEN 1 END) AS pending_sales
         FROM sales
         WHERE created_at >= ${dateFilter}`,

        `SELECT COALESCE(SUM(total), 0) AS purchases
         FROM purchases
         WHERE created_at >= ${dateFilter}`,

        `SELECT
            COUNT(*) AS total,
            SUM(CASE WHEN quantity <= 0 THEN 1 ELSE 0 END) AS out_of_stock,
            SUM(CASE WHEN quantity > 0 AND quantity <= minimum_stock THEN 1 ELSE 0 END) AS low_stock,
            SUM(CASE WHEN quantity > minimum_stock THEN 1 ELSE 0 END) AS available
         FROM products`,

        `SELECT p.id, p.name,
                SUM(si.quantity) AS units_sold,
                SUM(si.quantity * si.unit_price) AS revenue
         FROM sale_items si
         JOIN sales s ON s.id = si.sale_id
         JOIN products p ON p.id = si.product_id
         WHERE s.status = 'completed'
           AND s.created_at >= ${dateFilter}
         GROUP BY p.id
         ORDER BY units_sold DESC
         LIMIT 5`,

        `SELECT date(created_at) AS day,
                SUM(total) AS revenue
         FROM sales
         WHERE status = 'completed'
           AND created_at >= ${dateFilter}
         GROUP BY date(created_at)
         ORDER BY day ASC`,

        `SELECT id, name, quantity, minimum_stock
         FROM products
         WHERE quantity <= minimum_stock
         ORDER BY quantity ASC, name ASC
         LIMIT 10`
    ];

    db.get(queries[0], [days], (salesError, sales) => {
        if (salesError) return fail(res);

        db.get(queries[1], [days], (purchaseError, purchases) => {
            if (purchaseError) return fail(res);

            db.get(queries[2], [], (stockError, stock) => {
                if (stockError) return fail(res);

                db.all(queries[3], [days], (topError, topProducts) => {
                    if (topError) return fail(res);

                    db.all(queries[4], [days], (chartError, chart) => {
                        if (chartError) return fail(res);

                        db.all(queries[5], [], (alertError, lowStockProducts) => {
                            if (alertError) return fail(res);

                            const revenue = Number(sales.revenue || 0);
                            const cost = Number(purchases.purchases || 0);

                            res.json({
                                success: true,
                                period_days: days,
                                metrics: {
                                    revenue,
                                    sales: sales.completed_sales || 0,
                                    pending_sales: sales.pending_sales || 0,
                                    purchases: cost,
                                    estimated_profit: revenue - cost
                                },
                                stock: {
                                    total: stock.total || 0,
                                    available: stock.available || 0,
                                    low_stock: stock.low_stock || 0,
                                    out_of_stock: stock.out_of_stock || 0
                                },
                                top_products: topProducts,
                                low_stock_products: lowStockProducts,
                                chart
                            });
                        });
                    });
                });
            });
        });
    });
}

function fail(res) {
    res.status(500).json({
        success: false,
        message: "Erro ao gerar relatório."
    });
}


function getDashboardMetrics(req, res) {
    const queries = {
        stock: `
            SELECT
                COALESCE(SUM(quantity * purchase_price), 0) AS stock_value,
                COUNT(*) AS total_products
            FROM products
        `,
        incoming: `
            SELECT COALESCE(SUM(m.quantity * pi.unit_cost), 0) AS total
            FROM movements m
            JOIN purchase_items pi
              ON pi.purchase_id = m.reference_id
             AND pi.product_id = m.product_id
            WHERE m.type = 'purchase'
              AND date(m.created_at) >= date('now', 'start of month')
        `,
        outgoing: `
            SELECT COALESCE(SUM(total), 0) AS total
            FROM sales
            WHERE status = 'completed'
              AND date(created_at) >= date('now', 'start of month')
        `
    };

    db.get(queries.stock, [], (stockError, stock) => {
        if (stockError) return fail(res);

        db.get(queries.incoming, [], (incomingError, incoming) => {
            if (incomingError) return fail(res);

            db.get(queries.outgoing, [], (outgoingError, outgoing) => {
                if (outgoingError) return fail(res);

                res.json({
                    success: true,
                    dashboard: {
                        stock_value: Number(stock.stock_value || 0),
                        total_products: Number(stock.total_products || 0),
                        incoming: Number(incoming.total || 0),
                        outgoing: Number(outgoing.total || 0)
                    }
                });
            });
        });
    });
}
module.exports = { getReports, getDashboardMetrics };
