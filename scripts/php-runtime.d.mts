export function phpCommand(): { binary: string; args: string[] };
export function catalogEnvironment(production?: boolean): Record<string, string>;
