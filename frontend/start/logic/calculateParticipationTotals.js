export function calculateParticipationTotals(mealBlocks) {

    for (const block of mealBlocks) {

        for (const employee of block.employees) {

            employee.order_sales = 0;

            employee.card_sales = 0;
            employee.card_tips = 0;

            employee.cash_sales = 0;


            for (const order of employee.orders) {

                employee.order_sales += order.amount;

                employee.card_sales +=
                    order.card_payment;

                employee.cash_sales +=
                    order.cash_payment;


                // Calculate card tips using individual payments.
                // Only payments with Type = Credit count.
                for (const payment of (order.payments || [])) {

                    const type =
                        String(payment.type || "")
                            .trim()
                            .toUpperCase();

                    if (type === "CREDIT") {

                        employee.card_tips +=
                            (payment.tip || 0) +
                            (payment.gratuity || 0);

                    }

                }

            }


            // Cash left after covering sales.
            // This is the employee's cash tips.
            employee.cash_available =
                employee.cash_drop -
                employee.cash_sales;

        }

    }

}