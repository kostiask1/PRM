// Filter keys are independent of the COC7 identifiers saved in encounters and favorites.
export const cocSections: Record<string,string> = {
	COC7_BEASTS: "Beasts",
	COC7_HORRORS: "Traditional Horrors",
	COC7_MYTHOS: "Mythos Monsters",
};

export function sectionFor(type: unknown) {
	if (type === "Beast") return "COC7_BEASTS";
	if (type === "Traditional Horror") return "COC7_HORRORS";
	return "COC7_MYTHOS";
}

export function sectionLabel(source: string) {
	return cocSections[source] ? cocSections[source] + " (COC7)" : undefined;
}
