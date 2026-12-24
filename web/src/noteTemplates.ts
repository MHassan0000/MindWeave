export const templates = [
  {
    name: "Lecture",
    sections: ["Key idea", "Evidence and examples", "Questions to revisit"],
  },
  { name: "Concept", sections: ["Definition", "Connection", "Example"] },
  { name: "Worked example", sections: ["Problem", "Steps", "Takeaway"] },
] as const;

export function outline(name: string) {
  return (
    templates
      .find((template) => template.name === name)
      ?.sections.join("\n\n") ?? ""
  );
}
