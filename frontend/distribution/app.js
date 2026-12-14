
import { createTipDistribution }
from "./models/tipDistribution.js";

import { renderDistribution }
from "./render/renderDistribution.js";

import { rebuildDistributionPools }
from "./logic/rebuildDistributionPools.js";

import { calculateRoleRatios }
from "./logic/calculateRoleRatios.js";

import { distributeTips }
from "./logic/distributeTips.js";

import { distributePools }
from "./logic/distributePools.js";


// =================================================
// INDEXED DB
// =================================================

const DB_NAME = "HotTipsDB";
const STORE_NAME = "state";


// =================================================
// OPEN DATABASE
// =================================================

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

            const version = db.version;

            db.close();

            const upgradeRequest = indexedDB.open(
                DB_NAME,
                version + 1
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

    });

}


// =================================================
// LOAD STATE
// =================================================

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
            db.close();
        };

        request.onerror = () => {
            db.close();
            reject(request.error);
        };

    });

}


// =================================================
// SAVE STATE
// =================================================

async function saveState(key, value) {

    const db = await openDatabase();

    return new Promise((resolve, reject) => {

        const transaction = db.transaction(
            STORE_NAME,
            "readwrite"
        );

        const store = transaction.objectStore(STORE_NAME);
        const request = store.put(value, key);

        request.onsuccess = () => {
            resolve();
            db.close();
        };

        request.onerror = () => {
            db.close();
            reject(request.error);
        };

    });

}


// =================================================
// STATE
// =================================================

let mealBlocks = [];
let tipDistribution = [];


// =================================================
// SYNC TIP POINTS
// =================================================

function syncTipPointsFromMealBlocks() {

    console.log("========================================");
    console.log("TIP POINT SYNC START");
    console.log("========================================");

    if (
        !Array.isArray(mealBlocks) ||
        !Array.isArray(tipDistribution)
    ) {

        console.error("Tip point sync failed: arrays missing.", {
            mealBlocks,
            tipDistribution
        });

        return;
    }

    let updatedCount = 0;

    for (const sourceBlock of mealBlocks) {

        const targetBlock = tipDistribution.find(block => {

            const sameId =
                sourceBlock.id != null &&
                block.id != null &&
                String(sourceBlock.id) === String(block.id);

            const sameDate =
                String(block.date || "") ===
                String(sourceBlock.date || "");

            const sameMeal =
                String(block.meal || "") ===
                String(sourceBlock.meal || "");

            return (
                sameId ||
                (sameDate && sameMeal)
            );

        });

        if (!targetBlock) {

            console.warn("No matching distribution block for:", {
                date: sourceBlock.date,
                meal: sourceBlock.meal
            });

            continue;
        }

        for (const sourceEmployee of (sourceBlock.employees || [])) {

            const targetEmployee =
                (targetBlock.employees || []).find(
                    employee =>
                        String(employee.employee_id) ===
                        String(sourceEmployee.employee_id)
                );

            if (!targetEmployee) {
                continue;
            }

            const sourcePoints =
                Number(sourceEmployee.tip_points);

            if (!Number.isFinite(sourcePoints)) {
                continue;
            }

            console.log("SYNCING TIP POINTS:", {
                employee: sourceEmployee.name,
                employee_id: sourceEmployee.employee_id,
                date: sourceBlock.date,
                meal: sourceBlock.meal,
                oldPoints: targetEmployee.tip_points,
                newPoints: sourcePoints
            });

            targetEmployee.tip_points = sourcePoints;

            updatedCount++;

        }

    }

    console.log("TIP POINT SYNC COMPLETE");
    console.log("EMPLOYEES UPDATED:", updatedCount);
    console.log("========================================");

}


// =================================================
// REBUILD TIP OWNERS
// =================================================

function rebuildTipOwners(mealBlock) {

    mealBlock.tipOwners = [];

    for (const employee of (mealBlock.employees || [])) {

        const cashTips =
            Number(employee.cash_tips) || 0;

        const cardTips =
            Number(employee.card_tips) || 0;

        // Include positive or negative cash tips.
        // Preserve the existing positive card-tip rule.

        if (
            cashTips !== 0 ||
            cardTips > 0
        ) {

            mealBlock.tipOwners.push(employee);

        }

    }

    console.log("TIP OWNERS REBUILT:", {
        date: mealBlock.date,
        meal: mealBlock.meal,
        employeeCount: mealBlock.employees?.length || 0,
        tipOwnerCount: mealBlock.tipOwners.length,
        cashTips: money(
            mealBlock.tipOwners.reduce(
                (total, employee) =>
                    total + (Number(employee.cash_tips) || 0),
                0
            )
        )
    });

}


// =================================================
// SYNC CASH DROPS
// =================================================

function syncCashDropsFromMealBlocks() {

    console.log("========================================");
    console.log("CASH DROP SYNC START");
    console.log("========================================");

    if (
        !Array.isArray(mealBlocks) ||
        !Array.isArray(tipDistribution)
    ) {

        console.error("Cash drop sync failed: arrays missing", {
            mealBlocks,
            tipDistribution
        });

        return;
    }

    let updatedCount = 0;
    let totalCashDrop = 0;
    let totalCashSales = 0;
    let totalCashTips = 0;

    for (const sourceBlock of mealBlocks) {

        const targetBlock = tipDistribution.find(
            block =>
                String(block.date) === String(sourceBlock.date) &&
                String(block.meal) === String(sourceBlock.meal)
        );

        if (!targetBlock) {

            console.error("NO TARGET BLOCK FOUND:", {
                date: sourceBlock.date,
                meal: sourceBlock.meal
            });

            continue;
        }

        for (const sourceEmployee of (sourceBlock.employees || [])) {

            const targetEmployee =
                (targetBlock.employees || []).find(
                    employee =>
                        String(employee.employee_id) ===
                        String(sourceEmployee.employee_id)
                );

            if (!targetEmployee) {

                console.warn("EMPLOYEE NOT FOUND:", {
                    name: sourceEmployee.name,
                    employee_id: sourceEmployee.employee_id,
                    date: sourceBlock.date,
                    meal: sourceBlock.meal
                });

                continue;
            }

            // CASH DROP - CASH SALES

            const cashDrop =
                Number(sourceEmployee.cash_drop) || 0;

            const cashSales =
                Number(sourceEmployee.cash_sales) || 0;

            const cashTips =
                cashDrop - cashSales;

            // COPY CASH VALUES

            targetEmployee.cash_drop = cashDrop;
            targetEmployee.cash_sales = cashSales;
            targetEmployee.cash_sold = cashSales;
            targetEmployee.cash_tips = cashTips;
            targetEmployee.cash_remaining = cashTips;

            // DEBUG

            console.log("CASH TIP CALCULATION:", {
                employee: sourceEmployee.name,
                employee_id: sourceEmployee.employee_id,
                date: sourceBlock.date,
                meal: sourceBlock.meal,
                cashDrop,
                cashSales,
                cashTips
            });

            totalCashDrop += cashDrop;
            totalCashSales += cashSales;
            totalCashTips += cashTips;

            updatedCount++;

        }

        // IMPORTANT:
        // Rebuild tipOwners AFTER cash values have been synchronized.

        rebuildTipOwners(targetBlock);

    }

    console.log("CASH DROP SYNC COMPLETE", {
        updatedEmployees: updatedCount,
        totalCashDrop,
        totalCashSales,
        totalCashTips,
        expectedCashTips: totalCashDrop - totalCashSales
    });

    console.log("========================================");

}


// =================================================
// LOG TOTAL CASH DROP - CASH SALES
// =================================================

function logTotalCashDropMinusSales() {

    let totalCashDrop = 0;
    let totalCashSales = 0;
    let employeeCount = 0;

    for (const mealBlock of mealBlocks) {

        for (const employee of (mealBlock.employees || [])) {

            totalCashDrop +=
                Number(employee.cash_drop) || 0;

            totalCashSales +=
                Number(employee.cash_sales) || 0;

            employeeCount++;

        }

    }

    const totalCashTips =
        totalCashDrop - totalCashSales;

    console.log("========================================");

    console.log("ALL CASH DROP - CASH SALES:", {
        employeeCount,
        totalCashDrop: money(totalCashDrop),
        totalCashSales: money(totalCashSales),
        totalCashTips: money(totalCashTips)
    });

    console.log("========================================");

}


// =================================================
// LOAD APPLICATION STATE
// =================================================

async function loadApplicationState() {

    try {

        console.log("Starting Distribution page...");

        const savedMealBlocks =
            await loadState("mealBlocks");

        if (
            !Array.isArray(savedMealBlocks) ||
            savedMealBlocks.length === 0
        ) {

            console.warn("No meal blocks found in IndexedDB.");

            alert("No imported data found.");

            window.location.href =
                "../newStart/start.html";

            return false;

        }

        mealBlocks = savedMealBlocks;

        console.log("Meal blocks loaded:", mealBlocks);

        const savedTipDistribution =
            await loadState("tipDistribution");

        if (
            Array.isArray(savedTipDistribution) &&
            savedTipDistribution.length > 0
        ) {

            tipDistribution = savedTipDistribution;

            console.log("Existing tip distribution loaded.");

        } else {

            console.log("Creating new tip distribution...");

            tipDistribution =
                createTipDistribution(mealBlocks);

            console.log(
                "New tip distribution created:",
                tipDistribution
            );

        }

        if (
            !Array.isArray(tipDistribution) ||
            tipDistribution.length === 0
        ) {

            console.error("Tip distribution is empty.");

            alert("Could not create the tip distribution.");

            return false;

        }

        syncTipPointsFromMealBlocks();

        syncCashDropsFromMealBlocks();

        await saveState(
            "tipDistribution",
            tipDistribution
        );

        console.log(
            "Tip distribution after initial sync:",
            tipDistribution
        );

        return true;

    } catch (error) {

        console.error(
            "Could not load application state:",
            error
        );

        alert("Could not load the saved application data.");

        return false;

    }

}


// =================================================
// RECALCULATE DISTRIBUTION
// =================================================

function recalculateDistribution() {

    console.log("========================================");
    console.log("RECALCULATING DISTRIBUTION");

    syncCashDropsFromMealBlocks();

    for (const mealBlock of tipDistribution) {

        rebuildDistributionPools(mealBlock);

        calculateRoleRatios(mealBlock);

        distributeTips(mealBlock);

        distributePools(mealBlock);

    }

    console.log("RECALCULATION COMPLETE");
    console.log("========================================");

}


// =================================================
// UPDATE DISTRIBUTION TOTALS
// =================================================

function updateDistributionTotals() {

    let originalCashTips = 0;
    let regularCardTips = 0;
    let onlineCardTips = 0;
    let totalCashDistributed = 0;
    let totalCardDistributed = 0;

    for (const mealBlock of tipDistribution) {

        for (const employee of (mealBlock.employees || [])) {

            originalCashTips +=
                Number(employee.cash_tips) || 0;

            const cashKept =
                Number(employee.cash_kept) || 0;

            const cashPooled =
                Number(employee.pool_cash_received) || 0;

            totalCashDistributed +=
                cashKept + cashPooled;

            const cardKept =
                Number(employee.card_kept) || 0;

            const cardPooled =
                Number(employee.pool_card_received) || 0;

            totalCardDistributed +=
                cardKept + cardPooled;

        }

    }

    // REGULAR EMPLOYEE CREDIT CARD TIPS + GRATUITY

    for (const mealBlock of mealBlocks) {

        for (const employee of (mealBlock.employees || [])) {

            for (const order of (employee.orders || [])) {

                for (const payment of (order.payments || [])) {

                    if (
                        payment.status?.trim().toUpperCase() !== "CAPTURED" ||
                        payment.type?.trim().toUpperCase() !== "CREDIT"
                    ) {
                        continue;
                    }

                    regularCardTips +=
                        (Number(payment.tip) || 0) +
                        (Number(payment.gratuity) || 0);

                }

            }

        }

        // ONLINE CREDIT CARD TIPS + GRATUITY

        onlineCardTips +=
            Number(mealBlock.online_total) || 0;

    }

    const originalCardTips =
        regularCardTips + onlineCardTips;

    console.log("CARD TIP BREAKDOWN", {
        regularCardTips: money(regularCardTips),
        onlineCardTips: money(onlineCardTips),
        combinedTotal: money(originalCardTips)
    });

    // UPDATE ORIGINAL CASH TIPS

    const originalCashElement =
        document.getElementById("originalCashTips");

    if (originalCashElement) {
        originalCashElement.textContent =
            money(originalCashTips);
    }

    // UPDATE CASH DISTRIBUTED

    const cashElement =
        document.getElementById("totalCashDistributed");

    if (cashElement) {
        cashElement.textContent =
            money(totalCashDistributed);
    }

    // UPDATE ORIGINAL CARD TIPS

    const originalCardElement =
        document.getElementById("originalCardTips");

    if (originalCardElement) {
        originalCardElement.textContent =
            money(originalCardTips);
    }

    // UPDATE CARD DISTRIBUTED

    const cardElement =
        document.getElementById("totalCardDistributed");

    if (cardElement) {
        cardElement.textContent =
            money(totalCardDistributed);
    }

}


// =================================================
// MONEY
// =================================================

function money(cents) {

    return `$${(
        (Number(cents) || 0) / 100
    ).toFixed(2)}`;

}


// =================================================
// SAVE TIP DISTRIBUTION
// =================================================

async function saveTipDistribution() {

    try {

        await saveState(
            "tipDistribution",
            tipDistribution
        );

        console.log("Tip distribution saved.");

        return true;

    } catch (error) {

        console.error(
            "Could not save tip distribution:",
            error
        );

        return false;

    }

}


// =================================================
// REFRESH UI
// =================================================

async function refreshUI() {

    recalculateDistribution();

    updateDistributionTotals();

    await saveTipDistribution();

    renderDistribution(
        tipDistribution,
        refreshUI
    );

    // PRINT TOTAL AFTER REFRESH

    logTotalCashDropMinusSales();

}


// =================================================
// TIP POINT EDITING
// =================================================

document.addEventListener(
    "change",
    async (event) => {

        if (
            !event.target.classList.contains("tip-point-input")
        ) {
            return;
        }

        const employeeId =
            event.target.dataset.employeeId;

        const mealBlockId =
            event.target.dataset.mealBlockId;

        let newPoints =
            Number(event.target.value);

        if (
            Number.isNaN(newPoints) ||
            newPoints < 0
        ) {
            newPoints = 0;
        }

        event.target.value = newPoints;

        const mealBlock =
            tipDistribution.find(
                block =>
                    String(block.id) ===
                    String(mealBlockId)
            );

        if (!mealBlock) {

            console.warn(
                "Meal block not found:",
                mealBlockId
            );

            return;

        }

        const employee =
            (mealBlock.employees || []).find(
                employee =>
                    String(employee.employee_id) ===
                    String(employeeId)
            );

        if (!employee) {

            console.warn(
                "Employee not found:",
                employeeId
            );

            return;

        }

        employee.tip_points = newPoints;

        rebuildDistributionPools(mealBlock);

        calculateRoleRatios(mealBlock);

        distributeTips(mealBlock);

        distributePools(mealBlock);

        await saveTipDistribution();

        await refreshUI();

    }
);


// =================================================
// DEBUG
// =================================================

document
    .getElementById("debugObjects")
    ?.addEventListener(
        "click",
        async () => {

            const output =
                document.getElementById("debugOutput");

            if (!output) {
                return;
            }

            try {

                const savedMealBlocks =
                    await loadState("mealBlocks");

                const savedTipDistribution =
                    await loadState("tipDistribution");

                output.textContent =
                    JSON.stringify(
                        {
                            mealBlocks: savedMealBlocks,
                            tipDistribution: savedTipDistribution
                        },
                        null,
                        2
                    );

            } catch (error) {

                output.textContent =
                    String(error);

            }

        }
    );


// =================================================
// GO TO RESULTS
// =================================================

async function goToResults() {

    recalculateDistribution();

    const saved =
        await saveTipDistribution();

    if (!saved) {

        console.error(
            "Could not save final distribution."
        );

        return;

    }

    // PRINT FINAL TOTAL BEFORE NAVIGATION

    logTotalCashDropMinusSales();

    window.location.href =
        "../results/results.html";

}


// =================================================
// RESULTS / CONTINUE
// =================================================

document
    .getElementById("resultsButton")
    ?.addEventListener(
        "click",
        goToResults
    );

document
    .getElementById("continueButton")
    ?.addEventListener(
        "click",
        goToResults
    );

document
    .getElementById("topContinueButton")
    ?.addEventListener(
        "click",
        goToResults
    );


// =================================================
// BACK
// =================================================

async function goBack() {

    await saveTipDistribution();

    window.location.href =
        "../inputs/inputs.html";

}

document
    .getElementById("backButton")
    ?.addEventListener(
        "click",
        goBack
    );

document
    .getElementById("topBackButton")
    ?.addEventListener(
        "click",
        goBack
    );


// =================================================
// START
// =================================================

async function start() {

    const loaded =
        await loadApplicationState();

    if (!loaded) {
        return;
    }

    await refreshUI();

}

start();
