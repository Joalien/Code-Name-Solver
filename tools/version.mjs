// Écrit public/version.json juste avant une mise en ligne : l'app s'en sert pour dire sa version et repérer une plus récente.
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
writeFileSync("public/version.json", JSON.stringify({ commit: execSync("git rev-parse --short=7 HEAD").toString().trim(), date: new Date().toISOString() }));
