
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

const shiftInput = document.getElementById("shiftCsv");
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

const verificationContainer =
    document.getElementById("paymentVerification");

const verificationStatus =
    document.getElementById("verificationStatus");

const verificationSummary =
    document.getElementById("verificationSummary");

const verificationChecks =
    document.getElementById("verificationChecks");

const verificationDetails =
    document.getElementById("verificationDetails");

const verificationTotals =
    document.getElementById("verificationTotals");


// =====================================================
// PAYMENT VERIFICATION DROPDOWN
// =====================================================

let verificationDropdownStatus = null;

function setupVerificationDropdown() {
    if (!verificationContainer) {
        return;
    }

    // Prevent creating the dropdown more than once.
    if (verificationContainer.querySelector(".verification-dropdown")) {
        return;
    }

    const style = document.createElement("style");

    style.textContent = `
        #paymentVerification {
            margin-top: 24px;
            padding: 0;
            border: none;
            background: transparent;
        }

        .verification-dropdown {
            width: 100%;
            overflow: hidden;
            background: rgba(19, 29, 51, 0.9);
            border: 1px solid #263754;
            border-radius: 10px;
        }

        .verification-dropdown-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 16px;
            width: 100%;
            padding: 17px 20px;
            cursor: pointer;
            list-style: none;
            color: #f4f7ff;
            background: transparent;
            transition: background 0.2s ease;
        }

        .verification-dropdown-header::-webkit-details-marker {
            display: none;
        }

        .verification-dropdown-header:hover {
            background: rgba(255, 255, 255, 0.035);
        }

        .verification-dropdown-title {
            display: flex;
            flex-direction: column;
            gap: 4px;
            text-align: left;
        }

        .verification-dropdown-title strong {
            font-size: 15px;
            font-weight: 700;
        }

        .verification-dropdown-title span {
            color: #98a8c4;
            font-size: 12px;
            font-weight: 400;
        }

        .verification-dropdown-right {
            display: flex;
            align-items: center;
            gap: 14px;
            flex-shrink: 0;
        }

        .verification-dropdown-badge {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            padding: 5px 10px;
            border-radius: 20px;
            font-size: 11px;
            font-weight: 800;
            letter-spacing: 0.5px;
            background: rgba(152, 168, 196, 0.12);
            color: #98a8c4;
        }

        .verification-dropdown-badge.pass {
            color: #55d69e;
            background: rgba(85, 214, 158, 0.12);
        }

        .verification-dropdown-badge.fail {
            color: #ff6b81;
            background: rgba(255, 107, 129, 0.12);
        }

        .verification-dropdown-chevron {
            color: #98a8c4;
            font-size: 18px;
            transition: transform 0.2s ease;
        }

        .verification-dropdown[open] .verification-dropdown-chevron {
            transform: rotate(180deg);
        }

        .verification-dropdown-content {
            padding: 20px;
            border-top: 1px solid #263754;
        }

        .verification-dropdown-content h3 {
            margin: 24px 0 12px;
            color: #f4f7ff;
            font-size: 16px;
        }

        .verification-dropdown-content h3:first-child {
            margin-top: 0;
        }

        .verification-dropdown-content h4 {
            margin: 20px 0 10px;
            color: #98a8c4;
            font-size: 13px;
        }

        .verification-dropdown-content #verificationSummary {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 18px;
            padding: 16px;
            background: #101a2e;
            border: 1px solid #263754;
            border-radius: 8px;
            color: #98a8c4;
            font-size: 13px;
        }

        .verification-dropdown-content #verificationSummary strong {
            display: block;
            margin-bottom: 8px;
            color: #f4f7ff;
        }

        .verification-dropdown-content #verificationSummary br {
            display: none;
        }

        .verification-dropdown-content #verificationChecks {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
            gap: 10px;
            margin-top: 12px;
        }

        .verification-dropdown-content #verificationChecks h3 {
            grid-column: 1 / -1;
        }

        .verification-dropdown-content .verification-check {
            min-width: 0;
            padding: 13px 15px;
            background: #101a2e;
            border: 1px solid #263754;
            border-radius: 7px;
            color: #98a8c4;
            font-size: 12px;
            line-height: 1.7;
            overflow-wrap: anywhere;
        }

        .verification-dropdown-content .verification-check strong {
            display: block;
            margin-bottom: 4px;
            color: #f4f7ff;
            font-size: 13px;
        }

        .verification-dropdown-content .verification-check.pass {
            border-left: 3px solid #55d69e;
        }

        .verification-dropdown-content .verification-check.fail {
            border-left: 3px solid #ff6b81;
        }

        .verification-dropdown-content #verificationStatus {
            margin: 0 0 14px;
            font-size: 13px;
        }

        .verification-dropdown-content details {
            margin-top: 18px;
            padding-top: 14px;
            border-top: 1px solid #263754;
        }

        .verification-dropdown-content details summary {
            cursor: pointer;
            color: #8be7ff;
            font-size: 13px;
            font-weight: 600;
        }

        .verification-dropdown-content pre {
            max-height: 350px;
            overflow: auto;
            padding: 14px;
            white-space: pre-wrap;
            overflow-wrap: anywhere;
            background: #0b1220;
            border: 1px solid #263754;
            border-radius: 7px;
            color: #98a8c4;
            font-size: 11px;
            line-height: 1.6;
        }

        @media (max-width: 650px) {
            .verification-dropdown-header {
                padding: 14px;
            }

            .verification-dropdown-content {
                padding: 14px;
            }

            .verification-dropdown-content #verificationSummary {
                grid-template-columns: 1fr;
            }

            .verification-dropdown-content #verificationChecks {
                grid-template-columns: 1fr;
            }
        }
    `;

    document.head.appendChild(style);

    // Preserve all existing verification elements and their references.
    const content = document.createElement("div");
    content.className = "verification-dropdown-content";

    while (verificationContainer.firstChild) {
        content.appendChild(verificationContainer.firstChild);
    }

    const dropdown = document.createElement("details");
    dropdown.className = "verification-dropdown";

    const header = document.createElement("summary");
    header.className = "verification-dropdown-header";

    const title = document.createElement("div");
    title.className = "verification-dropdown-title";

    const titleText = document.createElement("strong");
    titleText.textContent = "Payment Verification";

    const subtitle = document.createElement("span");
    subtitle.textContent = "Review imported payment totals and records";

    title.append(titleText, subtitle);

    const right = document.createElement("div");
    right.className = "verification-dropdown-right";

    verificationDropdownStatus = document.createElement("span");
    verificationDropdownStatus.className =
        "verification-dropdown-badge";
    verificationDropdownStatus.textContent = "WAITING";

    const chevron = document.createElement("span");
    chevron.className = "verification-dropdown-chevron";
    chevron.textContent = "⌄";

    right.append(verificationDropdownStatus, chevron);
    header.append(title, right);

    dropdown.append(header, content);

    verificationContainer.replaceChildren(dropdown);

    // Start collapsed.
    dropdown.open = false;
}


// =====================================================
// UPDATE DROPDOWN STATUS
// =====================================================

function updateVerificationDropdownStatus(status, className) {
    if (!verificationDropdownStatus) {
        return;
    }

    verificationDropdownStatus.textContent = status;
    verificationDropdownStatus.className =
        `verification-dropdown-badge ${className || ""}`;
}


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
                order_location: location,
                order_timestamp: order.order_timestamp || "",
                order_time_min: order.order_time_min ?? null,
                order_day: order.order_day || "",
                server: order.server || ""
            });
        });
    }

    mealBlocks.forEach(block => {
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

    renderTables(finalData);

    console.log("========== DISPLAYED FINANCIAL TOTALS ==========");

    console.log({
        cardTips: totals.cardTips,
        employeeCardTips: totals.employeeCardTips,
        onlineCardTips: totals.onlineCardTips,
        cardGratuity: totals.cardGratuity,
        cardTipsAndGratuity: totalCardTipsAndGratuity,
        cashSales: totals.cashSales,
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

        updateVerificationDropdownStatus("WAITING", "");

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
            order_number: row["Order #"]?.trim() || "",
            server: row["Server"]?.trim() || "",
            order_date: row["Order Date"]?.trim() || "",
            payment_date: row["Date"]?.trim() || "",
            source: row["Source"]?.trim() || "",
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

    const sourceCashPayments = sourcePayments.filter(payment =>
        isCaptured(payment) && isCash(payment)
    );

    const finalCashPayments = finalPayments.filter(payment =>
        isCaptured(payment) && isCash(payment)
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

    const sourceCashById = groupByPaymentId(sourceCashPayments);
    const finalCashById = groupByPaymentId(finalCashPayments);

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

    // Extra object card payments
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


    // =================================================
    // CASH PAYMENT INVESTIGATION
    // =================================================

    const missingCashPayments = [];
    const cashPaymentAmountDifferences = [];
    const extraObjectCashPayments = [];

    sourceCashById.forEach((sourceRecords, paymentId) => {
        const finalRecords = finalCashById.get(paymentId) || [];

        sourceRecords.forEach((sourcePayment, index) => {
            const finalPayment = finalRecords[index];

            if (!finalPayment) {
                missingCashPayments.push({
                    payment_id: paymentId,
                    order_id: sourcePayment.order_id,
                    order_number: sourcePayment.order_number,
                    server: sourcePayment.server,
                    order_date: sourcePayment.order_date,
                    payment_date: sourcePayment.payment_date,
                    source: sourcePayment.source,
                    csv_amount: sourcePayment.amount,
                    object_amount: 0,
                    difference: -sourcePayment.amount,
                    issue: "Captured cash payment missing from final HotTips object"
                });

                return;
            }

            if (finalPayment.amount !== sourcePayment.amount) {
                cashPaymentAmountDifferences.push({
                    payment_id: paymentId,
                    order_id: sourcePayment.order_id,
                    order_number: sourcePayment.order_number,
                    server: sourcePayment.server,
                    order_date: sourcePayment.order_date,
                    employee: finalPayment.employee_name,
                    meal: finalPayment.meal,
                    order_location: finalPayment.order_location,
                    csv_amount: sourcePayment.amount,
                    object_amount: finalPayment.amount,
                    difference: finalPayment.amount - sourcePayment.amount,
                    issue: "Cash payment amount mismatch"
                });
            }
        });
    });

    finalCashById.forEach((records, paymentId) => {
        const sourceRecords = sourceCashById.get(paymentId) || [];

        records.forEach((payment, index) => {
            if (!sourceRecords[index]) {
                extraObjectCashPayments.push({
                    payment_id: paymentId,
                    order_id: payment.order_id,
                    employee: payment.employee_name,
                    meal: payment.meal,
                    order_location: payment.order_location,
                    object_amount: payment.amount,
                    issue: "Cash payment found in HotTips but not in source CSV"
                });
            }
        });
    });

    // CSV financial totals
    const csvTotals = {
        cashSales: 0,
        cardTips: 0,
        cardGratuity: 0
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

        cashPaymentDiagnostics: {
            csvCashPaymentCount: sourceCashPayments.length,
            finalObjectCashPaymentCount: finalCashPayments.length,
            missingCashPayments,
            cashPaymentAmountDifferences,
            extraObjectCashPayments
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

    updateVerificationDropdownStatus(
        allMatch ? "PASS" : "FAIL",
        allMatch ? "pass" : "fail"
    );

    // Summary
    if (verificationSummary) {
        verificationSummary.innerHTML = `
            <div>
                <strong>Source CSV</strong>
                <div>Cash Sales: ${formatCurrency(csvTotals.cashSales)}</div>
                <div>Card Tips: ${formatCurrency(csvTotals.cardTips)}</div>
                <div>Card Gratuity: ${formatCurrency(csvTotals.cardGratuity)}</div>
            </div>

            <div>
                <strong>Final HotTips Object</strong>
                <div>Cash Sales: ${formatCurrency(objectTotals.cashSales)}</div>
                <div>Card Tips: ${formatCurrency(objectTotals.cardTips)}</div>
                <div>Card Gratuity: ${formatCurrency(objectTotals.cardGratuity)}</div>
            </div>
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

            <h3>Cash Payment Investigation</h3>

            <div class="verification-check">
                Captured cash payments in CSV: ${sourceCashPayments.length}
            </div>

            <div class="verification-check">
                Captured cash payments in HotTips: ${finalCashPayments.length}
            </div>

            <div class="verification-check ${missingCashPayments.length === 0 ? "pass" : "fail"}">
                Missing cash payments: ${missingCashPayments.length}
            </div>

            <div class="verification-check ${cashPaymentAmountDifferences.length === 0 ? "pass" : "fail"}">
                Cash payment amount mismatches: ${cashPaymentAmountDifferences.length}
            </div>

            <div class="verification-check ${extraObjectCashPayments.length === 0 ? "pass" : "fail"}">
                Extra cash payments in HotTips: ${extraObjectCashPayments.length}
            </div>

            <h4>Missing Cash Payments</h4>

            ${missingCashPayments.length === 0
                ? `<div class="verification-check pass">No missing cash payments found.</div>`
                : missingCashPayments.map(payment => `
                    <div class="verification-check fail">
                        <strong>${payment.server || "Unknown Server"}</strong>
                        <div>Amount: ${formatCurrency(payment.csv_amount)}</div>
                        <div>Payment ID: ${payment.payment_id}</div>
                        <div>Order ID: ${payment.order_id}</div>
                        <div>Order #: ${payment.order_number || "N/A"}</div>
                        <div>Order Date: ${payment.order_date || "N/A"}</div>
                        <div>Payment Date: ${payment.payment_date || "N/A"}</div>
                        <div>Source: ${payment.source || "N/A"}</div>
                        <div>Issue: ${payment.issue}</div>
                    </div>
                `).join("")
            }

            <h4>Cash Amount Mismatches</h4>

            ${cashPaymentAmountDifferences.length === 0
                ? `<div class="verification-check pass">No cash amount mismatches found.</div>`
                : cashPaymentAmountDifferences.map(payment => `
                    <div class="verification-check fail">
                        <strong>${payment.server || "Unknown Server"}</strong>
                        <div>Payment ID: ${payment.payment_id}</div>
                        <div>Order ID: ${payment.order_id}</div>
                        <div>CSV Amount: ${formatCurrency(payment.csv_amount)}</div>
                        <div>HotTips Amount: ${formatCurrency(payment.object_amount)}</div>
                        <div>Difference: ${formatCurrency(payment.difference)}</div>
                        <div>Employee: ${payment.employee || "Unknown"}</div>
                        <div>Meal: ${payment.meal || "Unknown"}</div>
                        <div>Location: ${payment.order_location || "Unknown"}</div>
                    </div>
                `).join("")
            }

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
            extraObjectPayments,
            cashPaymentDiagnostics: report.cashPaymentDiagnostics
        }, null, 2);
    }

    // Totals output
    if (verificationTotals) {
        verificationTotals.textContent = JSON.stringify({
            csvTotals,
            objectTotals,
            cardTipDiagnostics: report.cardTipDiagnostics,
            cashPaymentDiagnostics: report.cashPaymentDiagnostics
        }, null, 2);
    }

    console.log("========== PAYMENT INVESTIGATION ==========");
    console.log(report);

    console.log("========== MISSING CASH PAYMENTS ==========");
    console.table(missingCashPayments);

    console.log("========== CASH PAYMENT AMOUNT MISMATCHES ==========");
    console.table(cashPaymentAmountDifferences);

    console.log("========== EXTRA OBJECT CASH PAYMENTS ==========");
    console.table(extraObjectCashPayments);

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

            await saveState(
                "mealBlocks",
                finalData.mealBlocks
            );

            console.log(
                "Meal blocks saved:",
                finalData.mealBlocks
            );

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

            updateVerificationDropdownStatus("WAITING", "");

            if (verificationSummary) verificationSummary.innerHTML = "";
            if (verificationChecks) verificationChecks.innerHTML = "";
            if (verificationDetails) verificationDetails.textContent = "";
            if (verificationTotals) verificationTotals.textContent = "";

            if (overallTotals) overallTotals.innerHTML = "";
            if (overallCashSales) overallCashSales.textContent = "";

            refreshUI();

            // Keep the dropdown collapsed after reset.
            const dropdown =
                verificationContainer?.querySelector(".verification-dropdown");

            if (dropdown) {
                dropdown.open = false;
            }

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
        setupVerificationDropdown();

        const db = await openDatabase();
        db.close();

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
