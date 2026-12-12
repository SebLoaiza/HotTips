
export async function readCsv(file) {

    if (!file) {
        throw new Error("No CSV file provided.");
    }

    const text = await file.text();

    const result = Papa.parse(text, {
        header: true,
        skipEmptyLines: true,
        transformHeader: header => header.trim()
    });

    if (result.errors.length > 0) {
        console.warn("CSV parsing warnings:", result.errors);
    }

    if (!result.meta.fields || result.meta.fields.length === 0) {
        throw new Error("CSV file contains no headers.");
    }

    return result.data;
}
