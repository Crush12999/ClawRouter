/**
 * Typed Error Classes for ClawRouter
 *
 * Provides structured errors for budget-related failures with
 * all necessary information for user-friendly error messages.
 */

/**
 * Thrown when the configured budget is insufficient for a request.
 */
export class InsufficientFundsError extends Error {
  readonly code = "INSUFFICIENT_FUNDS" as const;
  readonly currentBalanceUSD: string;
  readonly requiredUSD: string;
  readonly accountId?: string;

  constructor(opts: { currentBalanceUSD: string; requiredUSD: string; accountId?: string }) {
    const msg = [
      `Insufficient balance. Current: ${opts.currentBalanceUSD}, Required: ${opts.requiredUSD}`,
      `Options:`,
      `  1. Increase the configured budget${opts.accountId ? ` for ${opts.accountId}` : ""}`,
      `  2. Choose a lower-cost model`,
    ].join("\n");
    super(msg);
    this.name = "InsufficientFundsError";
    this.currentBalanceUSD = opts.currentBalanceUSD;
    this.requiredUSD = opts.requiredUSD;
    this.accountId = opts.accountId;
  }
}

/**
 * Thrown when no budget is available for a request.
 */
export class EmptyBudgetError extends Error {
  readonly code = "EMPTY_BUDGET" as const;
  readonly accountId?: string;

  constructor(accountId?: string) {
    const msg = [
      `No available budget.`,
      `Options:`,
      `  1. Increase the configured budget${accountId ? ` for ${accountId}` : ""}`,
      `  2. Choose a lower-cost model`,
    ].join("\n");
    super(msg);
    this.name = "EmptyBudgetError";
    this.accountId = accountId;
  }
}

/**
 * Type guard to check if an error is InsufficientFundsError.
 */
export function isInsufficientFundsError(error: unknown): error is InsufficientFundsError {
  return error instanceof Error && (error as InsufficientFundsError).code === "INSUFFICIENT_FUNDS";
}

/**
 * Type guard to check if an error is EmptyBudgetError.
 */
export function isEmptyBudgetError(error: unknown): error is EmptyBudgetError {
  return error instanceof Error && (error as EmptyBudgetError).code === "EMPTY_BUDGET";
}

/**
 * Type guard to check if an error is a budget-related error.
 */
export function isBudgetError(error: unknown): error is InsufficientFundsError | EmptyBudgetError {
  return isInsufficientFundsError(error) || isEmptyBudgetError(error);
}

/**
 * Thrown when RPC call fails (network error, node down, etc).
 * Distinguishes upstream failures from exhausted budgets.
 */
export class RpcError extends Error {
  readonly code = "RPC_ERROR" as const;
  readonly originalError: unknown;

  constructor(message: string, originalError?: unknown) {
    super(`RPC error: ${message}. Check network connectivity.`);
    this.name = "RpcError";
    this.originalError = originalError;
  }
}

/**
 * Type guard to check if an error is RpcError.
 */
export function isRpcError(error: unknown): error is RpcError {
  return error instanceof Error && (error as RpcError).code === "RPC_ERROR";
}
