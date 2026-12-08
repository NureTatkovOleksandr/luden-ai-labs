type ApiRecord = Record<string, unknown>;

function record(value: unknown): ApiRecord | null {
    return value !== null && typeof value === 'object' ? value as ApiRecord : null;
}

export function responseToken(value: unknown): string | undefined {
    const result = record(value);
    const token = result?.token ?? record(result?.data)?.token;
    return typeof token === 'string' ? token : undefined;
}

export function apiErrorStatus(error: unknown): number | undefined {
    const status = record(error)?.status;
    return typeof status === 'number' ? status : undefined;
}

export function apiErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof Error) return error.message;
    const result = record(error);
    const data = record(result?.data) ?? record(record(result?.response)?.data);
    const message = data?.message ?? result?.message;
    return typeof message === 'string' ? message : fallback;
}
