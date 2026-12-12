
import { readCsv } from "./csv.js";

// Convert decimal hours into whole minutes
function hoursToMinutes(value) {
    const hours = Number(value) || 0;
    return Math.round(hours * 60);
}

// Convert a time such as "09:00 AM" into minutes after midnight
function timeToMinutes(value) {

    if (!value) {
        return null;
    }

    const [time, period] = value.trim().split(" ");
    let [hours, minutes] = time.split(":").map(Number);

    if (period === "AM" && hours === 12) {
        hours = 0;
    } else if (period === "PM" && hours !== 12) {
        hours += 12;
    }

    return hours * 60 + minutes;
}

export async function parseShifts(file) {

    if (!file) {
        console.log("SHIFT CSV: No file selected.");
        return;
    }

    const rows = await readCsv(file);

    console.log("========== ALL SHIFTS ==========");
    console.log("Total CSV rows:", rows.length);

    const shifts = [];

    let currentShift = null;

    rows.forEach(row => {

        const employee = row["Employee"]?.trim();

        // A row with an employee name starts a new shift
        if (employee) {

            const timeIn = timeToMinutes(row["Time In"]);
            let timeOut = timeToMinutes(row["Time Out"]);

            // If clock-out is earlier than clock-in,
            // the shift ended on the following day.
            if (timeOut !== null && timeIn !== null && timeOut < timeIn) {
                timeOut += 1440;
            }

            currentShift = {
                employee: employee,
                employeeGuid: row["Employee Guid"]?.trim() || "",
                job: row["Job"]?.trim() || "",
                date: row["Date"]?.trim() || "",

                // Times are now stored as minutes
                timeIn: timeIn,
                timeOut: timeOut,

                // Durations are also stored in minutes
                totalMinutes: hoursToMinutes(row["Total Hours"]),
                unpaidBreakMinutes: hoursToMinutes(row["Unpaid Break Time"]),
                paidBreakMinutes: hoursToMinutes(row["Paid Break Time"]),
                payableMinutes: hoursToMinutes(row["Payable Hours"]),

                breaks: []
            };

            shifts.push(currentShift);
        }

        // Rows without employee names belong to the previous shift
        const breakName = row["Break Name"]?.trim();

        if (currentShift && breakName) {

            currentShift.breaks.push({
                name: breakName,
                start: row["Break Start"]?.trim() || "",
                end: row["Break End"]?.trim() || "",
                durationMinutes: hoursToMinutes(row["Break Duration"])
            });
        }
    });

    console.log("========== EMPLOYEE SHIFTS ==========");
    console.log("Total shifts:", shifts.length);
    console.log(shifts);
    console.table(shifts);

    return shifts;
}
