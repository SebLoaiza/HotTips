// Restaurant meal schedule

const mealSchedule = {

    Sunday: {
        lunchStart: 10 * 60 + 15,
        lunchEnd: 17 * 60,
        dinnerStart: 17 * 60,
        dinnerEnd: 23 * 60 + 30
    },

    Monday: {
        lunchStart: 10 * 60 + 15,
        lunchEnd: 17 * 60,
        dinnerStart: 17 * 60,
        dinnerEnd: 23 * 60 + 30
    },

    Tuesday: {
        lunchStart: 10 * 60 + 15,
        lunchEnd: 17 * 60,
        dinnerStart: 17 * 60,
        dinnerEnd: 23 * 60 + 30
    },

    Wednesday: {
        lunchStart: 10 * 60 + 15,
        lunchEnd: 17 * 60,
        dinnerStart: 17 * 60,
        dinnerEnd: 23 * 60 + 30
    },

    Thursday: {
        lunchStart: 10 * 60 + 15,
        lunchEnd: 17 * 60,
        dinnerStart: 17 * 60,
        dinnerEnd: 23 * 60 + 30
    },

    Friday: {
        lunchStart: 10 * 60 + 15,
        lunchEnd: 17 * 60,
        dinnerStart: 17 * 60,
        dinnerEnd: 25 * 60
    },

    Saturday: {
        lunchStart: 10 * 60 + 15,
        lunchEnd: 17 * 60,
        dinnerStart: 17 * 60,
        dinnerEnd: 25 * 60
    }

};

export function getMealSchedule(dateString) {

    const date = new Date(dateString);

    const day = date.toLocaleDateString("en-US", {
        weekday: "long",
        timeZone: "UTC"
    });

    return mealSchedule[day];
}