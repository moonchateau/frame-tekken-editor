#!/usr/bin/env node
import { buildCli } from '../src/cli.js';

await buildCli().parseAsync(process.argv);
