import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const contractsDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const exports = [
  ['GatePayments', 'src/GatePayments.sol/GatePayments.json'],
  ['TestUSDC', 'src/TestUSDC.sol/TestUSDC.json'],
];

for (const [name, artifactPath] of exports) {
  const artifact = JSON.parse(
    await readFile(resolve(contractsDirectory, 'artifacts', artifactPath), 'utf8'),
  );
  const outputPath = resolve(contractsDirectory, 'abi', `${name}.json`);
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, `${JSON.stringify(artifact.abi, null, 2)}\n`);
}
