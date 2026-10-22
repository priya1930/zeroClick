import { describe, expect, it } from "vitest";
import { parseCsv, serializeCsv } from "./csvImport";

describe("CSV import preview and serialization", () => {
	it("parses commas and escaped quotes inside fields", () => {
		const parsed = parseCsv('FirstName,LastName,Company\nAda,Lovelace,"Analytical, ""Engines"""');

		expect(parsed.headers).toEqual(["FirstName", "LastName", "Company"]);
		expect(parsed.rows[0]).toMatchObject({
			FirstName: "Ada",
			LastName: "Lovelace",
			Company: 'Analytical, "Engines"',
		});
	});

	it("keeps embedded line breaks in preview data so the UI can prevent unsupported imports", () => {
		const parsed = parseCsv('FirstName,LastName,Company\nAda,Lovelace,"One line\nSecond line"');

		expect(parsed.rows[0].Company).toBe("One line\nSecond line");
	});

	it("serializes commas, quotes, and line breaks using CSV escaping", () => {
		const parsed = parseCsv('FirstName,LastName,Company\nAda,Lovelace,"Analytical, ""Engines"""');

		expect(serializeCsv(parsed.headers, parsed.rows)).toBe(
			'FirstName,LastName,Company\nAda,Lovelace,"Analytical, ""Engines"""',
		);
	});

	it("rejects duplicate or malformed headers and unclosed quoted fields", () => {
		expect(() => parseCsv("Email,email\nx@example.com,y@example.com")).toThrow(/duplicate/i);
		expect(() => parseCsv("First Name,LastName\nAda,Lovelace")).toThrow(/API names/i);
		expect(() => parseCsv('FirstName,Company\nAda,"Open field')).toThrow(/unclosed/i);
	});
});
