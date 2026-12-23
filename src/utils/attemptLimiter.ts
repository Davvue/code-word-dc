export interface AttemptLimiterOptions {
    /** Attempts allowed per key within `windowMs`. */
    maxAttempts: number;
    windowMs: number;
    /** Current time in milliseconds; tests pass their own clock. */
    now?: () => number;
}

export type Attempt =
    /** Call `refund` if the attempt shouldn't count, e.g. it succeeded. */
    { allowed: true; refund: () => void } | { allowed: false; retryAt: Date };

/** Keys are swept for expired attempts once there are more than this. */
const SWEEP_THRESHOLD = 1000;

/**
 * Limits how often each key (e.g. a user) can attempt something within a
 * sliding time window. Kept in memory, so it resets when the bot restarts.
 *
 * An attempt is recorded as soon as it's allowed, before its outcome is
 * known, so firing many attempts at once can't get past the limit.
 */
export class AttemptLimiter {
    private readonly attempts = new Map<string, number[]>();
    private readonly maxAttempts: number;
    private readonly windowMs: number;
    private readonly now: () => number;

    constructor({
        maxAttempts,
        windowMs,
        now = Date.now,
    }: AttemptLimiterOptions) {
        this.maxAttempts = maxAttempts;
        this.windowMs = windowMs;
        this.now = now;
    }

    /** How many keys are currently tracked. */
    public get trackedKeys(): number {
        return this.attempts.size;
    }

    public attempt(key: string): Attempt {
        const now = this.now();
        const recent = this.recentAttempts(key, now);

        if (recent.length >= this.maxAttempts) {
            const oldest = Math.min(...recent);
            return {
                allowed: false,
                retryAt: new Date(oldest + this.windowMs),
            };
        }

        recent.push(now);
        this.attempts.set(key, recent);
        if (this.attempts.size > SWEEP_THRESHOLD) this.sweep(now);

        let refunded = false;
        return {
            allowed: true,
            refund: () => {
                if (refunded) return;
                refunded = true;
                this.remove(key, now);
            },
        };
    }

    /** The key's attempts still inside the window. */
    private recentAttempts(key: string, now: number): number[] {
        const since = now - this.windowMs;
        return (this.attempts.get(key) ?? []).filter((at) => at > since);
    }

    private remove(key: string, at: number): void {
        const attempts = this.attempts.get(key);
        if (attempts === undefined) return;
        const index = attempts.indexOf(at);
        if (index !== -1) attempts.splice(index, 1);
        if (attempts.length === 0) this.attempts.delete(key);
    }

    /** Forgets keys without recent attempts, so memory stays bounded. */
    private sweep(now: number): void {
        for (const key of this.attempts.keys()) {
            const recent = this.recentAttempts(key, now);
            if (recent.length === 0) {
                this.attempts.delete(key);
            } else {
                this.attempts.set(key, recent);
            }
        }
    }
}
