const PUBLIC_CLASS = /\bpublic\s+(?:final\s+|abstract\s+)*class\s+([A-Za-z_$][\w$]*)/;
const ANY_CLASS = /\bclass\s+([A-Za-z_$][\w$]*)/;

export function javaClassName(code: string): string {
  const match = code.match(PUBLIC_CLASS) ?? code.match(ANY_CLASS);
  return match ? match[1] : "Main";
}

export function renameJavaClass(code: string, from: string, to: string): string {
  const declaration = new RegExp(`\\bclass\\s+${from.replace(/\$/g, "\\$")}\\b`);
  const references = new RegExp(`\\b${from.replace(/\$/g, "\\$")}\\s*\\.`, "g");
  return code.replace(declaration, `class ${to}`).replace(references, `${to}.`);
}
