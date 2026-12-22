import type { DataSource, EntityManager } from "typeorm";

const queues = new WeakMap<DataSource, Promise<unknown>>();

/**
 * Runs `work` in a transaction, one at a time per DataSource.
 *
 * The better-sqlite3 driver shares a single connection, so a transaction
 * started while another is open is nested into it as a savepoint instead of
 * running on its own: a rollback in one would undo the other. Queueing them
 * avoids that. Use this for every write that has to be atomic.
 */
export function transaction<T>(
    db: DataSource,
    work: (tx: EntityManager) => Promise<T>
): Promise<T> {
    const previous = queues.get(db) ?? Promise.resolve();
    const run = previous.then(() => db.transaction(work));
    // Keep the queue going even if this transaction fails
    queues.set(
        db,
        run.catch(() => undefined)
    );
    return run;
}
