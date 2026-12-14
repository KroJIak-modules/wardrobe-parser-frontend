import { getAvailabilityToggleState, getVisibilityToggleState } from "./admin-products-presentation";
import type { AdminProductsTableItem } from "./admin-types";
import type { ProductWriteState } from "../shared/product-state";

export type ProductStatusAction = "visibility" | "availability";

type Pending = { action: ProductStatusAction; resolve: (success: boolean) => void };
type Entry = { confirmed: AdminProductsTableItem; pending: Pending[] };

// Requests for a product are serialized; pending clicks are replayed on the last
// confirmed server state, including after a rejection or server normalization.
export class ProductStatusQueue {
  private entries = new Map<number, Entry>();
  private revisions = new Map<number, { revision: number; item: AdminProductsTableItem }>();
  private revision = 0;

  constructor(private callbacks: {
    write: (id: number, state: ProductWriteState) => Promise<AdminProductsTableItem>;
    render: (item: AdminProductsTableItem, settled: boolean) => void;
    error: (error: unknown) => void;
  }) {}

  private apply(item: AdminProductsTableItem, action: ProductStatusAction): AdminProductsTableItem {
    const state = action === "visibility" ? getVisibilityToggleState(item) : getAvailabilityToggleState(item);
    return state ? { ...item, ...state } : item;
  }

  private render(entry: Entry, settled: boolean) {
    const item = entry.pending.reduce((current, pending) => this.apply(current, pending.action), entry.confirmed);
    this.revisions.set(item.id, { revision: ++this.revision, item });
    this.callbacks.render(item, settled);
  }

  enqueue(item: AdminProductsTableItem, action: ProductStatusAction): Promise<boolean> {
    let entry = this.entries.get(item.id);
    if (!entry) {
      entry = { confirmed: item, pending: [] };
      this.entries.set(item.id, entry);
    }
    const current = entry;
    const result = new Promise<boolean>((resolve) => current.pending.push({ action, resolve }));
    this.render(current, false);
    if (current.pending.length === 1) void this.drain(item.id, current);
    return result;
  }

  snapshot(): number { return this.revision; }

  overlay(item: AdminProductsTableItem, since: number): AdminProductsTableItem {
    const entry = this.entries.get(item.id);
    const newer = this.revisions.get(item.id);
    const status = entry ? entry.pending.reduce((current, pending) => this.apply(current, pending.action), entry.confirmed)
      : newer && newer.revision > since ? newer.item : null;
    return status ? { ...item, visibility_status: status.visibility_status, availability_mode: status.availability_mode, orderability_status: status.orderability_status } : item;
  }

  private async drain(id: number, entry: Entry) {
    while (entry.pending.length) {
      const pending = entry.pending[0];
      const state = pending.action === "visibility"
        ? getVisibilityToggleState(entry.confirmed)
        : getAvailabilityToggleState(entry.confirmed);
      if (!state) {
        entry.pending.shift();
        pending.resolve(false);
        this.callbacks.error(new Error("Нельзя переключить режим наличия"));
      } else {
        try {
          entry.confirmed = await this.callbacks.write(id, state);
          entry.pending.shift();
          pending.resolve(true);
        } catch (error) {
          entry.pending.shift();
          pending.resolve(false);
          this.callbacks.error(error);
        }
      }
      if (!entry.pending.length) this.entries.delete(id);
      this.render(entry, entry.pending.length === 0);
    }
  }
}
