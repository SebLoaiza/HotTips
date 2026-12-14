
import { parsePayments } from "./parsing/payments.js";
import { parseShifts } from "./parsing/shifts.js";

import {
    createHotTipsData,
    buildHotTipsMealBlocks,
    attachOrdersToEmployees,
    getHotTipsData
} from "./parsing/hotTipsData.js";

import { renderTables } from "./render/renderTables.js";


// =====================================================
// INDEXED DB
// =====================================================

const DB_NAME = "HotTipsDB";
const STORE_NAME = "state";


// =====================================================
// FILE INPUTS
// =====================================================

// Time Entry CSV
const shiftInput = document.getElementById("shiftCsv");

// Payment Details CSV
const paymentInput = document.getElementById("paymentCsv");


// =====================================================
// FRONTEND ELEMENTS
// =====================================================

const overallTotals = document.getElementById("overallTotals");
const overallCashSales = document.getElementById("overallCashSales");

const debugButton = document.getElementById("debugObjects");
const debugOutput = document.getElementById("debugOutput");

const nextButton = document.getElementById("nextPage");
const resetButton = document.getElementById("resetProcess");

const shiftCard = document.getElementById("shiftCard");
const paymentCard = document.getElementById("paymentCard");

const verificationStatus = document.getElementById("verificationStatus");
const verificationSummary = document.getElementById("verificationSummary");
const verificationChecks = document.getElementById("verificationChecks");
const verificationDetails = document.getElementById("verificationDetails");
const verificationTotals = document.getElementById("verificationTotals");


// =====================================================
// APPLICATION DATA
// =====================================================

const hotTipsData = createHotTipsData();

let shifts = [];
let parsedOrders = [];
let rawPaymentRows = [];

let shiftLoaded = false;
let paymentLoaded = false;


// =====================================================
// INITIAL BUTTON STATE
// =====================================================

if (nextButton) {
    nextButton.disabled = true;
}


// =====================================================
// INDEXED DB
// =====================================================

function openDatabase() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME);

        request.onupgradeneeded = () => {
            const db = request.result;

            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME);
            }
        };

        request.onsuccess = () => {
            const db = request.result;

            if (db.objectStoreNames.contains(STORE_NAME)) {
                resolve(db);
                return;
            }

            const currentVersion = db.version;

            db.close();

            const upgradeRequest = indexedDB.open(
                DB_NAME,
                currentVersion + 1
            );

            upgradeRequest.onupgradeneeded = () => {
                const upgradedDB = upgradeRequest.result;

                if (!upgradedDB.objectStoreNames.contains(STORE_NAME)) {
                    upgradedDB.createObjectStore(STORE_NAME);
                }
            };

            upgradeRequest.onsuccess = () => {
                resolve(upgradeRequest.result);
            };

            upgradeRequest.onerror = () => {
                reject(upgradeRequest.error);
            };
        };

        request.onerror = () => {
            reject(request.error);
        };

        request.onblocked = () => {
            reject(
                new Error("HotTips database is blocked by another open page.")
            );
        };
    });
}


// =====================================================
// SAVE STATE
// =====================================================

async function saveState(key, value) {
    const db = await openDatabase();

    return new Promise((resolve, reject) => {
        const transaction = db.transaction(
            STORE_NAME,
            "readwrite"
        );

        const store = transaction.objectStore(STORE_NAME);

        store.put(value, key);

        transaction.oncomplete = () => {
            db.close();
            resolve();
        };

        transaction.onerror = () => {
            db.close();
            reject(transaction.error);
        };

        transaction.onabort = () => {
            db.close();

            reject(
                transaction.error ||
                new Error("IndexedDB transaction aborted.")
            );
        };
    });
}


// =====================================================
// LOAD STATE
// =====================================================

async function loadState(key) {
    const db = await openDatabase();

    return new Promise((resolve, reject) => {
        const transaction = db.transaction(
            STORE_NAME,
            "readonly"
        );

        const store = transaction.objectStore(STORE_NAME);
        const request = store.get(key);

        request.onsuccess = () => {
            resolve(request.result);
        };

        request.onerror = () => {
            reject(request.error);
        };

        transaction.oncomplete = () => {
            db.close();
        };

        transaction.onerror = () => {
            db.close();
            reject(transaction.error);
        };
    });
}


// =====================================================
// CLEAR STATE
// =====================================================

async function clearApplicationState() {
    const db = await openDatabase();

    return new Promise((resolve, reject) => {
        const transaction = db.transaction(
            STORE_NAME,
            "readwrite"
        );

        const store = transaction.objectStore(STORE_NAME);

        store.clear();

        transaction.oncomplete = () => {
            db.close();
            resolve();
        };

        transaction.onerror = () => {
            db.close();
            reject(transaction.error);
        };

        transaction.onabort = () => {
            db.close();
            reject(transaction.error);
        };
    });
}


// =====================================================
// HELPERS
// =====================================================

function formatCurrency(amount) {
    return (Number(amount || 0) / 100).toLocaleString("en-US", {
        style: "currency",
        currency: "USD"
    });
}

function toCents(value) {
    const amount = Number(value);

    if (!Number.isFinite(amount)) {
        return 0;
    }

    return Math.round(amount * 100);
}

function isCaptured(payment) {
    return String(payment.status || "").trim().toUpperCase() === "CAPTURED";
}

function isCredit(payment) {
    return String(payment.type || "").trim().toUpperCase() === "CREDIT";
}

function isCash(payment) {
    return String(payment.type || "").trim().toUpperCase() === "CASH";
}

function isOther(payment) {
    return String(payment.type || "").trim().toUpperCase() === "OTHER";
}


// =====================================================
// DATA READINESS
// =====================================================

function hasTimeEntryData() {
    return shiftLoaded && shifts.length > 0;
}

function hasPaymentData() {
    return paymentLoaded && rawPaymentRows.length > 0;
}

function canContinue() {
    return (
        hasTimeEntryData() &&
        hasPaymentData() &&
        hotTipsData.mealBlocks.length > 0
    );
}


// =====================================================
// UPDATE UPLOAD CARD STATUS
// =====================================================

function updateCardStatus() {
    shiftCard?.classList.toggle(
        "completed",
        hasTimeEntryData()
    );

    paymentCard?.classList.toggle(
        "completed",
        hasPaymentData()
    );
}


// =====================================================
// CONTINUE BUTTON
// =====================================================

function updateContinueButton() {
    if (!nextButton) {
        return;
    }

    updateCardStatus();

    nextButton.disabled = !canContinue();

    console.log("Continue status:", {
        timeEntryUploaded: hasTimeEntryData(),
        paymentUploaded: hasPaymentData(),
        mealBlocksCreated: hotTipsData.mealBlocks.length,
        canContinue: canContinue()
    });
}


// =====================================================
// ATTACH PAYMENT ORDERS TO EMPLOYEES
// =====================================================

function attachParsedOrders() {
    if (
        shifts.length === 0 ||
        parsedOrders.length === 0
    ) {
        return;
    }

    attachOrdersToEmployees(
        hotTipsData,
        parsedOrders
    );

    console.log(
        "Updated HotTips data:",
        hotTipsData
    );
}


// =====================================================
// FINAL OBJECT PAYMENT COLLECTION
//
// Reads:
// 1. block.employees[].orders[]
// 2. block.orders[]
//
// Payment IDs are collected only once.
// =====================================================

function getFinalObjectPaymentRecords(finalData) {
    const records = [];
    const seenPaymentIds = new Set();

    const mealBlocks = finalData.mealBlocks || [];

    function collectOrderPayments(
        order,
        block,
        employeeName,
        location
    ) {
        (order.payments || []).forEach(payment => {
            const paymentId = String(
                payment.payment_id || ""
            ).trim();

            if (
                paymentId &&
                seenPaymentIds.has(paymentId)
            ) {
                return;
            }

            if (paymentId) {
                seenPaymentIds.add(paymentId);
            }

            records.push({
                ...payment,
                employee_name: employeeName,
                meal: block.meal,
                date: block.date,
                order_id: order.order_id,
                order_source: order.source || "Unknown",
                order_location: location
            });
        });
    }

    mealBlocks.forEach(block => {
        // Employee orders
        (block.employees || []).forEach(employee => {
            const employeeName =
                employee.employee_name ||
                employee.name ||
                employee.server ||
                employee.employee_id ||
                "Unknown Employee";

            (employee.orders || []).forEach(order => {
                collectOrderPayments(
                    order,
                    block,
                    employeeName,
                    "EMPLOYEE"
                );
            });
        });

        // Online / meal-block orders
        (block.orders || []).forEach(order => {
            collectOrderPayments(
                order,
                block,
                order.server || "ONLINE ORDER",
                "MEAL BLOCK"
            );
        });
    });

    return records;
}


// =====================================================
// CALCULATE FINAL OBJECT TOTALS
// =====================================================

function calculateObjectTotals(paymentRecords) {
    const totals = {
        cashSales: 0,
        cardTips: 0,
        cardGratuity: 0,
        otherPayments: 0,
        employeeCardTips: 0,
        onlineCardTips: 0,
        attachedPaymentTips: 0
    };

    paymentRecords.forEach(payment => {
        if (!isCaptured(payment)) {
            return;
        }

        const amount = Number(payment.amount) || 0;
        const tip = Number(payment.tip) || 0;
        const gratuity = Number(payment.gratuity) || 0;

        if (isCash(payment)) {
            totals.cashSales += amount;
        }

        if (isCredit(payment)) {
            totals.cardTips += tip;
            totals.cardGratuity += gratuity;
            totals.attachedPaymentTips += tip;

            if (payment.order_location === "MEAL BLOCK") {
                totals.onlineCardTips += tip;
            } else {
                totals.employeeCardTips += tip;
            }
        }

        if (isOther(payment)) {
            totals.otherPayments += amount;
        }
    });

    return totals;
}


// =====================================================
// UPDATE FINANCIAL TOTALS AND TABLES
// =====================================================

function updateFinancialTotals() {
    const finalData = getHotTipsData(hotTipsData);

    const paymentRecords =
        getFinalObjectPaymentRecords(finalData);

    const totals = calculateObjectTotals(paymentRecords);

    const totalCardTipsAndGratuity =
        totals.cardTips + totals.cardGratuity;

    if (overallTotals) {
        overallTotals.innerHTML = `
            <div>Card Tips: ${formatCurrency(totals.cardTips)}</div>
            <div>Gratuity: ${formatCurrency(totals.cardGratuity)}</div>
            <strong>
                Total: ${formatCurrency(totalCardTipsAndGratuity)}
            </strong>
        `;
    }

    if (overallCashSales) {
        overallCashSales.textContent =
            formatCurrency(totals.cashSales);
    }

    // Render both reporting tables.
    renderTables(finalData);

    console.log("========== DISPLAYED FINANCIAL TOTALS ==========");

    console.log({
        cardTips: totals.cardTips,
        employeeCardTips: totals.employeeCardTips,
        onlineCardTips: totals.onlineCardTips,
        cardGratuity: totals.cardGratuity,
        cardTipsAndGratuity: totalCardTipsAndGratuity,
        cashSales: totals.cashSales,
        otherPayments: totals.otherPayments,
        paymentRecords: paymentRecords.length
    });
}


// =====================================================
// PAYMENT VERIFICATION
// =====================================================

function verifyPaymentData() {
    if (rawPaymentRows.length === 0) {
        if (verificationStatus) {
            verificationStatus.textContent =
                "Waiting for Payment Details CSV...";

            verificationStatus.className =
                "verification-pending";
        }

        if (verificationSummary) verificationSummary.innerHTML = "";
        if (verificationChecks) verificationChecks.innerHTML = "";
        if (verificationDetails) verificationDetails.textContent = "";
        if (verificationTotals) verificationTotals.textContent = "";

        return;
    }

    const finalData = getHotTipsData(hotTipsData);

    // Source CSV payments
    const sourcePayments = rawPaymentRows
        .filter(row => row["Order Id"]?.trim())
        .map(row => ({
            payment_id: row["Payment Id"]?.trim() || "",
            order_id: row["Order Id"]?.trim() || "",
            type: row["Type"]?.trim() || "",
            status: row["Status"]?.trim() || "",
            amount: toCents(row["Amount"]),
            tip: toCents(row["Tip"]),
            gratuity: toCents(row["Gratuity"])
        }));

    // Final object payments
    const finalPayments =
        getFinalObjectPaymentRecords(finalData);

    const sourceCardPayments = sourcePayments.filter(payment =>
        isCaptured(payment) && isCredit(payment)
    );

    const finalCardPayments = finalPayments.filter(payment =>
        isCaptured(payment) && isCredit(payment)
    );

    // Group by payment ID
    function groupByPaymentId(payments) {
        const grouped = new Map();

        payments.forEach(payment => {
            if (!payment.payment_id) return;

            if (!grouped.has(payment.payment_id)) {
                grouped.set(payment.payment_id, []);
            }

            grouped.get(payment.payment_id).push(payment);
        });

        return grouped;
    }

    const sourceById = groupByPaymentId(sourceCardPayments);
    const finalById = groupByPaymentId(finalCardPayments);

    // Compare card payments
    const paymentDifferences = [];

    sourceById.forEach((sourceRecords, paymentId) => {
        const finalRecords = finalById.get(paymentId) || [];

        if (finalRecords.length === 0) {
            paymentDifferences.push({
                payment_id: paymentId,
                employee: "NOT ATTACHED",
                csv_tip: sourceRecords[0].tip,
                object_tip: 0,
                difference: -sourceRecords[0].tip,
                issue: "Payment missing from final object"
            });

            return;
        }

        sourceRecords.forEach((sourcePayment, index) => {
            const finalPayment = finalRecords[index];

            if (!finalPayment) {
                paymentDifferences.push({
                    payment_id: paymentId,
                    employee: "NOT ATTACHED",
                    csv_tip: sourcePayment.tip,
                    object_tip: 0,
                    difference: -sourcePayment.tip,
                    issue: "Payment missing from final object"
                });

                return;
            }

            const fieldDifferences = [];

            if (finalPayment.amount !== sourcePayment.amount) {
                fieldDifferences.push("Amount");
            }

            if (finalPayment.tip !== sourcePayment.tip) {
                fieldDifferences.push("Tip");
            }

            if (finalPayment.gratuity !== sourcePayment.gratuity) {
                fieldDifferences.push("Gratuity");
            }

            if (
                String(finalPayment.type).trim().toUpperCase() !==
                String(sourcePayment.type).trim().toUpperCase()
            ) {
                fieldDifferences.push("Type");
            }

            if (
                String(finalPayment.status).trim().toUpperCase() !==
                String(sourcePayment.status).trim().toUpperCase()
            ) {
                fieldDifferences.push("Status");
            }

            if (fieldDifferences.length > 0) {
                paymentDifferences.push({
                    payment_id: paymentId,
                    employee: finalPayment.employee_name || "Unknown",
                    date: finalPayment.date || "",
                    meal: finalPayment.meal || "",
                    order_location: finalPayment.order_location,
                    csv_amount: sourcePayment.amount,
                    object_amount: finalPayment.amount,
                    csv_tip: sourcePayment.tip,
                    object_tip: finalPayment.tip,
                    difference: finalPayment.tip - sourcePayment.tip,
                    csv_gratuity: sourcePayment.gratuity,
                    object_gratuity: finalPayment.gratuity,
                    issue: `Mismatch: ${fieldDifferences.join(", ")}`
                });
            }
        });
    });

    // Extra object payments
    const extraObjectPayments = [];

    finalById.forEach((records, paymentId) => {
        if (!sourceById.has(paymentId)) {
            records.forEach(payment => {
                extraObjectPayments.push({
                    payment_id: paymentId,
                    employee: payment.employee_name,
                    order_location: payment.order_location,
                    object_tip: payment.tip,
                    issue: "Payment not found in source CSV"
                });
            });
        }
    });

    // CSV financial totals
    const csvTotals = {
        cashSales: 0,
        cardTips: 0,
        cardGratuity: 0,
        otherPayments: 0
    };

    sourcePayments.forEach(payment => {
        if (!isCaptured(payment)) return;

        if (isCash(payment)) {
            csvTotals.cashSales += payment.amount;
        }

        if (isCredit(payment)) {
            csvTotals.cardTips += payment.tip;
            csvTotals.cardGratuity += payment.gratuity;
        }

        if (isOther(payment)) {
            csvTotals.otherPayments += payment.amount;
        }
    });

    // Final object totals
    const objectTotals =
        calculateObjectTotals(finalPayments);

    // Card tip diagnostics
    const csvCardTipTotal = csvTotals.cardTips;
    const attachedPaymentTipTotal = objectTotals.attachedPaymentTips;
    const employeeCardTipTotal = objectTotals.employeeCardTips;
    const onlineCardTipTotal = objectTotals.onlineCardTips;

    const paymentTipDifference =
        attachedPaymentTipTotal - csvCardTipTotal;

    const employeeTipDifference =
        employeeCardTipTotal -
        (attachedPaymentTipTotal - onlineCardTipTotal);

    // Financial comparison
    const comparisons = [
        {
            name: "Cash Sales",
            csv: csvTotals.cashSales,
            object: objectTotals.cashSales
        },
        {
            name: "Card Tips",
            csv: csvTotals.cardTips,
            object: objectTotals.cardTips
        },
        {
            name: "Card Gratuity",
            csv: csvTotals.cardGratuity,
            object: objectTotals.cardGratuity
        },
        {
            name: "Other Payments",
            csv: csvTotals.otherPayments,
            object: objectTotals.otherPayments
        }
    ];

    const allMatch = comparisons.every(item =>
        item.csv === item.object
    );

    const report = {
        allMatch,
        csvTotals,
        objectTotals,

        cardTipDiagnostics: {
            csvCardTipTotal,
            attachedPaymentTipTotal,
            employeeCardTipTotal,
            onlineCardTipTotal,
            paymentTipDifference,
            employeeTipDifference
        },

        cardPaymentCounts: {
            csv: sourceCardPayments.length,
            finalObject: finalCardPayments.length
        },

        cardPaymentDifferences: paymentDifferences,
        extraObjectPayments
    };

    // Status
    if (verificationStatus) {
        verificationStatus.textContent = allMatch
            ? "PASS: All financial totals match."
            : "FAIL: Financial totals do not match.";

        verificationStatus.className = allMatch
            ? "verification-pass"
            : "verification-fail";
    }

    // Summary
    if (verificationSummary) {
        verificationSummary.innerHTML = `
            <strong>Source CSV</strong>
            <div>Cash Sales: ${formatCurrency(csvTotals.cashSales)}</div>
            <div>Card Tips: ${formatCurrency(csvTotals.cardTips)}</div>
            <div>Card Gratuity: ${formatCurrency(csvTotals.cardGratuity)}</div>
            <div>Other Payments: ${formatCurrency(csvTotals.otherPayments)}</div>

            <br>

            <strong>Final HotTips Object</strong>
            <div>Cash Sales: ${formatCurrency(objectTotals.cashSales)}</div>
            <div>Card Tips: ${formatCurrency(objectTotals.cardTips)}</div>
            <div>Card Gratuity: ${formatCurrency(objectTotals.cardGratuity)}</div>
            <div>Other Payments: ${formatCurrency(objectTotals.otherPayments)}</div>
        `;
    }

    // Financial checks
    if (verificationChecks) {
        verificationChecks.innerHTML = `
            <h3>Financial Comparison</h3>

            ${comparisons.map(item => {
                const matches = item.csv === item.object;

                return `
                    <div class="verification-check ${matches ? "pass" : "fail"}">
                        <strong>${item.name}</strong>
                        <div>CSV: ${formatCurrency(item.csv)}</div>
                        <div>HotTips: ${formatCurrency(item.object)}</div>
                        <div>Difference: ${formatCurrency(item.object - item.csv)}</div>
                        <div>${matches ? "✓ Match" : "✗ Mismatch"}</div>
                    </div>
                `;
            }).join("")}

            <h3>Card Tip Investigation</h3>

            <div class="verification-check">
                CSV Card Tips: ${formatCurrency(csvCardTipTotal)}
            </div>

            <div class="verification-check">
                Employee Order Card Tips: ${formatCurrency(employeeCardTipTotal)}
            </div>

            <div class="verification-check">
                Online Order Card Tips: ${formatCurrency(onlineCardTipTotal)}
            </div>

            <div class="verification-check">
                All Attached Payment Tips: ${formatCurrency(attachedPaymentTipTotal)}
            </div>

            <div class="verification-check ${paymentTipDifference === 0 ? "pass" : "fail"}">
                Payment Attachment Difference: ${formatCurrency(paymentTipDifference)}
            </div>

            <div class="verification-check ${employeeTipDifference === 0 ? "pass" : "fail"}">
                Employee Payment Calculation Difference: ${formatCurrency(employeeTipDifference)}
            </div>

            <div class="verification-check">
                Card payments in CSV: ${sourceCardPayments.length}
            </div>

            <div class="verification-check">
                Card payments in object: ${finalCardPayments.length}
            </div>

            <div class="verification-check">
                Card payments with differences: ${paymentDifferences.length}
            </div>

            <div class="verification-check">
                Extra object payments: ${extraObjectPayments.length}
            </div>
        `;
    }

    // Detailed differences
    if (verificationDetails) {
        verificationDetails.textContent = JSON.stringify({
            cardTipDiagnostics: report.cardTipDiagnostics,
            cardPaymentDifferences: paymentDifferences,
            extraObjectPayments
        }, null, 2);
    }

    // Totals output
    if (verificationTotals) {
        verificationTotals.textContent = JSON.stringify({
            csvTotals,
            objectTotals,
            cardTipDiagnostics: report.cardTipDiagnostics
        }, null, 2);
    }

    console.log("========== CARD TIP INVESTIGATION ==========");
    console.log(report);

    console.table(paymentDifferences);

    return report;
}


// =====================================================
// REFRESH UI
// =====================================================

function refreshUI() {
    updateFinancialTotals();
    updateContinueButton();
}


// =====================================================
// TIME ENTRY CSV
// =====================================================

if (shiftInput) {
    shiftInput.addEventListener("change", async () => {
        const file = shiftInput.files[0];

        if (!file) {
            return;
        }

        try {
            console.log("Reading Time Entry CSV...");

            shifts = await parseShifts(file);

            if (!shifts || shifts.length === 0) {
                throw new Error("No time entry records were found.");
            }

            shiftLoaded = true;

            buildHotTipsMealBlocks(
                hotTipsData,
                shifts
            );

            attachParsedOrders();

            console.log("Time Entry CSV loaded:", shifts.length);

            refreshUI();
            verifyPaymentData();

            console.log("HotTips data:", hotTipsData);
        }

        catch (error) {
            console.error("TIME ENTRY CSV failed:", error);

            shiftLoaded = false;

            shiftCard?.classList.remove("completed");

            updateContinueButton();

            alert(
                "Could not process the Time Entry CSV.\n\n" +
                error.message
            );
        }
    });
}


// =====================================================
// PAYMENT DETAILS CSV
// =====================================================

if (paymentInput) {
    paymentInput.addEventListener("change", async () => {
        const file = paymentInput.files[0];

        if (!file) {
            return;
        }

        try {
            console.log("Reading Payment Details CSV...");

            const paymentData = await parsePayments(file);

            parsedOrders = paymentData.orders || [];
            rawPaymentRows = paymentData.rawRows || [];

            if (rawPaymentRows.length === 0) {
                throw new Error("No payment records were found.");
            }

            paymentLoaded = true;

            console.log("Payment orders:", parsedOrders);
            console.log("Total orders:", parsedOrders.length);
            console.log("Original CSV rows:", rawPaymentRows.length);

            attachParsedOrders();

            refreshUI();
            verifyPaymentData();
        }

        catch (error) {
            console.error("PAYMENT CSV failed:", error);

            paymentLoaded = false;

            paymentCard?.classList.remove("completed");

            updateContinueButton();

            alert(
                "Could not process the Payment Details CSV.\n\n" +
                error.message
            );
        }
    });
}


// =====================================================
// DEBUG OBJECTS
// =====================================================

if (debugButton) {
    debugButton.addEventListener("click", () => {
        const finalData = getHotTipsData(hotTipsData);

        if (debugOutput) {
            debugOutput.textContent = JSON.stringify(
                finalData,
                null,
                2
            );
        }

        console.log("========== FINAL HOT TIPS DATA ==========");
        console.log(finalData);

        verifyPaymentData();
    });
}


// =====================================================
// NEXT PAGE
// =====================================================

// =====================================================
// NEXT PAGE
// =====================================================

if (nextButton) {
    nextButton.addEventListener("click", async () => {

        if (!canContinue()) {
            alert(
                "Please upload both the Time Entry CSV and Payment Details CSV first."
            );

            updateContinueButton();
            return;
        }

        try {
            nextButton.disabled = true;

            console.log("Saving final HotTips object...");

            const finalData = getHotTipsData(hotTipsData);

            // Save mealBlocks using the key expected by Inputs.
            await saveState(
                "mealBlocks",
                finalData.mealBlocks
            );

            console.log(
                "Meal blocks saved:",
                finalData.mealBlocks
            );

            // Navigate to Inputs.
            window.location.href = "../inputs/inputs.html";

        } catch (error) {

            console.error(
                "Could not save HotTips data:",
                error
            );

            alert(
                "Could not save the data before continuing.\n\n" +
                error.message
            );

            updateContinueButton();
        }
    });
}

// =====================================================
// RESET
// =====================================================

if (resetButton) {
    resetButton.addEventListener("click", async () => {
        const confirmed = confirm(
            "Reset the current process?\n\n" +
            "All imported data will be removed."
        );

        if (!confirmed) {
            return;
        }

        try {
            await clearApplicationState();

            shifts = [];
            parsedOrders = [];
            rawPaymentRows = [];

            shiftLoaded = false;
            paymentLoaded = false;

            // Reset the HotTips data object.
            hotTipsData.mealBlocks = [];

            if (shiftInput) {
                shiftInput.value = "";
            }

            if (paymentInput) {
                paymentInput.value = "";
            }

            if (debugOutput) {
                debugOutput.textContent = "";
            }

            if (verificationStatus) {
                verificationStatus.textContent =
                    "Waiting for Payment Details CSV...";

                verificationStatus.className =
                    "verification-pending";
            }

            if (verificationSummary) verificationSummary.innerHTML = "";
            if (verificationChecks) verificationChecks.innerHTML = "";
            if (verificationDetails) verificationDetails.textContent = "";
            if (verificationTotals) verificationTotals.textContent = "";

            if (overallTotals) overallTotals.innerHTML = "";
            if (overallCashSales) overallCashSales.textContent = "";

            refreshUI();

            console.log("HotTips process reset.");
        }

        catch (error) {
            console.error("Could not reset application:", error);

            alert("Could not completely reset the application.");
        }
    });
}


// =====================================================
// START APPLICATION
// =====================================================

async function start() {
    console.log("Starting HotTips Newstart...");

    try {
        await openDatabase();

        updateCardStatus();
        updateContinueButton();

        console.log("HotTips Newstart initialized.");
    }

    catch (error) {
        console.error("Could not initialize HotTips:", error);

        alert(
            "Could not initialize the HotTips application.\n\n" +
            error.message
        );
    }
}

start();
