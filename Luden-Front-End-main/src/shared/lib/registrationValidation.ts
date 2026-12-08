export function validateRegistration(email: string, password: string, confirmation: string): 'missing' | 'mismatch' | null {
    if (!email || !password || !confirmation) return 'missing';
    if (password !== confirmation) return 'mismatch';
    return null;
}
