
import { getMealSchedule } from "./mealSchedule.js";

// Convert a date into YYYY-MM-DD
function getDayKey(dateString) {
    const date = new Date(dateString);

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

// Get weekday name
function getWeekday(dateString) {
    return new Date(dateString).toLocaleDateString("en-US", {
        weekday: "long"
    });
}

// Convert AM/PM time into minutes after midnight
function timeToMinutes(value) {
    if (!value) return null;

    const [time, period] = value.trim().split(/\s+/);
    let [hours, minutes] = time.split(":").map(Number);

    if (period === "AM" && hours === 12) {
        hours = 0;
    } else if (period === "PM" && hours !== 12) {
        hours += 12;
    }

    return hours * 60 + minutes;
}

// Convert an employee name into a consistent format
function cleanEmployeeName(name) {
    const parts = name.split(",");

    if (parts.length === 2) {
        const last = parts[0].trim().replace(/\s+/g, " ");
        const first = parts[1].trim().replace(/\s+/g, " ");

        return {
            name: `${last}, ${first}`,
            normalizedName: `${first} ${last}`.toUpperCase()
        };
    }

    const cleaned = name.trim().replace(/\s+/g, " ");

    return {
        name: cleaned,
        normalizedName: cleaned.toUpperCase()
    };
}

// Convert a break into minutes and account for overnight shifts
function getBreakTimes(breakItem, shift) {
    let start = timeToMinutes(breakItem.start);
    let end = timeToMinutes(breakItem.end);

    if (start === null || end === null) {
        return null;
    }

    // A break after midnight belongs to the following day
    if (start < shift.timeIn) {
        start += 1440;
    }

    if (end < start) {
        end += 1440;
    }

    return { start, end };
}

// Find the overlapping portion of two time ranges
function getOverlap(start1, end1, start2, end2) {
    const start = Math.max(start1, start2);
    const end = Math.min(end1, end2);

    if (start >= end) {
        return null;
    }

    return { start, end };
}

// Add an employee's shift portion to a meal block
function addEmployeeShift(mealBlock, shift, overlap) {

    // Find breaks that overlap this meal portion
    const mealBreaks = [];

    shift.breaks.forEach(breakItem => {

        const breakTimes = getBreakTimes(breakItem, shift);

        if (!breakTimes) return;

        const breakOverlap = getOverlap(
            breakTimes.start,
            breakTimes.end,
            overlap.start,
            overlap.end
        );

        if (breakOverlap) {
            mealBreaks.push([
                breakOverlap.start,
                breakOverlap.end
            ]);
        }
    });

    // Calculate the actual worked time for this portion
    const shiftDuration = overlap.end - overlap.start;

    const breakMinutes = mealBreaks.reduce(
        (total, item) => total + (item[1] - item[0]),
        0
    );

    const workedMinutes = Math.max(
        0,
        shiftDuration - breakMinutes
    );

    // Identify the employee
    const employeeKey = shift.employeeGuid || shift.employee;

    // Look for an existing entry in this meal block
    let employeeEntry = mealBlock.employees.find(
        employee => employee.employee_id === employeeKey
    );

    // Create the employee entry if this is their first shift
    if (!employeeEntry) {

        const cleanedName = cleanEmployeeName(shift.employee);

        employeeEntry = {
            employee_id: employeeKey,
            name: cleanedName.name,
            normalized_name: cleanedName.normalizedName,
            role: shift.job,
            standard_role: shift.job,
            meal_start: overlap.start,
            meal_end: overlap.end,
            worked_minutes: 0,
            lost_minutes: 0,
            breaks: [],
            orders: [],
            card_sales: 0,
            card_tips: 0,
            cash_sales: 0,
            cash_drop: 0,
            cash_tips: 0,
            tip_points: 1,
            trainer_employee_id: null,
            trainer_employee_name: "",
            order_sales: 0,
            cash_available: 0,

            // Internal tracking, removed before returning the result
            _longestShift: -1,
            _earliestShift: Infinity
        };

        mealBlock.employees.push(employeeEntry);
    }

    // Expand the employee's meal time range
    employeeEntry.meal_start = Math.min(
        employeeEntry.meal_start,
        overlap.start
    );

    employeeEntry.meal_end = Math.max(
        employeeEntry.meal_end,
        overlap.end
    );

    // Add this shift's worked time
    employeeEntry.worked_minutes += workedMinutes;

    // Add the actual breaks
    employeeEntry.breaks.push(...mealBreaks);

    // Select the role from the longest shift portion
    const duration = overlap.end - overlap.start;

    if (
        duration > employeeEntry._longestShift ||
        (
            duration === employeeEntry._longestShift &&
            shift.timeIn < employeeEntry._earliestShift
        )
    ) {
        employeeEntry.role = shift.job;
        employeeEntry.standard_role = shift.job;
        employeeEntry._longestShift = duration;
        employeeEntry._earliestShift = shift.timeIn;
    }
}

// Create lunch and dinner blocks and place employees into them
export function createMealBlocks(shifts) {

    const mealBlocks = [];

    // Get unique dates from the imported shifts
    const dates = [...new Set(
        shifts.map(shift => shift.date)
    )];

    // First, create all meal blocks
    dates.forEach(date => {

        const schedule = getMealSchedule(date);

        if (!schedule) {
            console.warn("No meal schedule found for:", date);
            return;
        }

        const dayKey = getDayKey(date);
        const weekday = getWeekday(date);

        mealBlocks.push({
            date: date,
            day_key: dayKey,
            meal: "Lunch",
            start: schedule.lunchStart,
            end: schedule.lunchEnd,
            online_total: 0,
            employees: []
        });

        mealBlocks.push({
            date: date,
            day_key: dayKey,
            meal: "Dinner",
            start: schedule.dinnerStart,
            end: schedule.dinnerEnd,
            online_total: 0,
            employees: []
        });
    });

    // Next, place each shift into the appropriate meal blocks
    shifts.forEach(shift => {

        const employeeMealBlocks = mealBlocks.filter(
            block => block.date === shift.date
        );

        employeeMealBlocks.forEach(mealBlock => {

            // Find the portion of the shift inside this meal
            const overlap = getOverlap(
                shift.timeIn,
                shift.timeOut,
                mealBlock.start,
                mealBlock.end
            );

            if (!overlap) return;

            addEmployeeShift(mealBlock, shift, overlap);
        });
    });

    // Sort employee breaks and remove internal tracking properties
    mealBlocks.forEach(mealBlock => {

        mealBlock.employees.forEach(employee => {

            employee.breaks.sort(
                (a, b) => a[0] - b[0]
            );

            delete employee._longestShift;
            delete employee._earliestShift;
        });
    });

    console.log("========== MEAL BLOCKS ==========");
    console.log("Total meal blocks:", mealBlocks.length);
    console.table(mealBlocks);

    // Print employees in each meal block
    mealBlocks.forEach(block => {
        console.log(
            `${block.date} - ${block.meal}`,
            block.employees
        );
    });

    return mealBlocks;
}
