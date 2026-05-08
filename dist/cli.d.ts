#!/usr/bin/env node
import { s as startDirectProxy } from './direct-proxy-CE_Dh6J4.js';

type CliArgs = {
    version: boolean;
    help: boolean;
    queryStatus: boolean;
    queryModels: boolean;
    setup: boolean;
    port?: number;
    unknown: string[];
};
type SignalName = "SIGINT" | "SIGTERM";
type CliRuntime = {
    log: (message: string) => void;
    error: (message: string) => void;
    exit: (code: number) => void;
    onSignal: (signal: SignalName, listener: () => void) => void;
    startProxy: typeof startDirectProxy;
};
declare function isMain(moduleUrl?: string, argvEntry?: string): boolean;
declare function queryProxy(path: string, port: number): Promise<unknown>;
declare function parseArgs(args: string[]): CliArgs;
declare function runCli(rawArgs: string[], runtime?: Partial<CliRuntime>): Promise<void>;

export { type CliArgs, type CliRuntime, isMain, parseArgs, queryProxy, runCli };
