import { readCsv } from "./parsing/csv.js";
import { parsePayments } from "./parsing/payments.js";
import { parseShifts } from "./parsing/shifts.js";
import { createMealBlocks } from "./parsing/mealBlocks.js";


// File inputs
const shiftInput = document.getElementById("shiftCsv");
const orderInput = document.getElementById("orderCsv");
const paymentInput = document.getElementById("paymentCsv");


// Read and print a CSV
async function readFile(file, name) {

    if (!file) {
        console.log(`${name}: No file selected.`);
        return;
    }

    try {
        console.log(`\n========== ${name} ==========`);

        const rows = await readCsv(file);

        console.log("File:", file.name);
        console.log("Rows:", rows.length);
        console.log("CSV Contents:", rows);
    }
    catch (error) {
        console.error(`${name} failed:`, error);
    }
}


// Read each file when uploaded
shiftInput.addEventListener("change", async () => {
    try {
        console.log("Reading shift CSV...");

        const shifts = await parseShifts(shiftInput.files[0]);

        console.log("Shifts received:", shifts);

        // Create the empty lunch and dinner meal blocks
        const mealBlocks = createMealBlocks(shifts);

        const aldrichId = "ff042151-61a1-4e06-951f-7185db9816af";

        const aldrichOct27 = mealBlocks
            .filter(block => block.day_key === "2026-10-27")
            .map(block => ({
                date: block.date,
                meal: block.meal,
                employees: block.employees.filter(
                    employee => employee.employee_id === aldrichId
                )
            }));

        console.log(
            "ALDRICH OCTOBER 27:",
            JSON.stringify(aldrichOct27, null, 2)
        );

        console.log("Meal blocks received:", mealBlocks);


        // Print the first shift with its complete break information
        console.log(
            "FIRST SHIFT:",
            JSON.stringify(shifts[0], null, 2)
        );


        // Print the second shift with its complete break information
        console.log(
            "SECOND SHIFT:",
            JSON.stringify(shifts[1], null, 2)
        );


        // Print all shifts belonging to Aldrich Chua
        console.log(
            "ALDRICH SHIFTS:",
            JSON.stringify(
                shifts.filter(shift =>
                    shift.employee === "Chua, Aldrich"
                ),
                null,
                2
            )
        );

    }
    catch (error) {
        console.error("SHIFT CSV failed:", error);
    }
});


orderInput.addEventListener("change", () => {
    readFile(orderInput.files[0], "ORDER CSV");
});


paymentInput.addEventListener("change", async () => {
    try {
        const orders = await parsePayments(paymentInput.files[0]);

        if (!orders) return;

        console.log("PAYMENT ORDERS READY:", orders);
        console.log("TOTAL ORDERS:", orders.length);
    }
    catch (error) {
        console.error("PAYMENT CSV failed:", error);
    }
});