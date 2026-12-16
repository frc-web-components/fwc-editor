// The type definitions behind the live examples' completions: everything an example can
// import, and what that imports in turn. @frc-web-components/react's come from its source
// in this repository, like the sandbox's copy of it.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

export interface ExampleTypes {
  /** Type definitions and package.json files, by their path in a project, such as "/node_modules/react/index.d.ts". */
  files: Record<string, string>;
  /** What an example can import from each module, to suggest with its import. */
  exports: Record<string, { name: string; kind: 'function' | 'component' | 'type' | 'value' }[]>;
}

/** This repository's packages the examples use, by name. Their other dependencies are in the root's node_modules. */
const LOCAL: Record<string, string> = {
  '@frc-web-components/react': 'react',
  '@frc-web-components/wpilib-ws': 'wpilib-ws',
};

export function collectTypes(repo: string): ExampleTypes {
  const slashes = (file: string) => file.replaceAll('\\', '/');
  const packages = path.join(repo, 'packages');
  const nodeModules = path.join(repo, 'node_modules');
  const source = (name: string, file = 'index.ts') => path.join(packages, LOCAL[name], 'src', file);

  const program = ts.createProgram({
    rootNames: [source('@frc-web-components/react'), source('@frc-web-components/react', 'hooks/index.ts')],
    options: {
      target: ts.ScriptTarget.ES2022,
      lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      jsx: ts.JsxEmit.ReactJSX,
      strict: true,
      skipLibCheck: true,
      declaration: true,
      emitDeclarationOnly: true,
      types: [],
      paths: { '@frc-web-components/wpilib-ws': [source('@frc-web-components/wpilib-ws')] },
    },
  });

  const files: ExampleTypes['files'] = {};
  const addPackageJson = (folder: string, inProject: string) => {
    files[`${inProject}/package.json`] ??= readFileSync(path.join(folder, 'package.json'), 'utf8');
  };

  // The packages of this repository. Their definitions come out with the source's paths, and
  // aren't written to disk.
  program.emit(undefined, (file, text) => {
    for (const [name, folder] of Object.entries(LOCAL)) {
      const from = `${slashes(path.join(packages, folder, 'src'))}/`;
      if (slashes(file).startsWith(from)) files[`/node_modules/${name}/dist/${slashes(file).slice(from.length)}`] = text;
    }
  });
  for (const [name, folder] of Object.entries(LOCAL)) addPackageJson(path.join(packages, folder), `/node_modules/${name}`);

  // The packages they use. TypeScript's own definitions, such as lib.dom.d.ts, are in Monaco.
  const add = (fileName: string, text: string) => {
    const inModules = path.relative(nodeModules, fileName);
    if (inModules.startsWith('..')) return;
    const file = slashes(inModules);
    files[`/node_modules/${file}`] = text;
    const folder = file.match(/^(?:.*\/node_modules\/)?(?:@[^/]+\/)?[^/]+/)![0];
    addPackageJson(path.join(nodeModules, folder), `/node_modules/${folder}`);
  };
  for (const file of program.getSourceFiles()) {
    if (file.isDeclarationFile && !program.isSourceFileDefaultLibrary(file)) add(file.fileName, file.text);
  }
  // JSX compiles to this, so nothing above imports it.
  for (const name of ['@types/react/jsx-runtime.d.ts']) {
    const file = path.join(nodeModules, name);
    add(file, readFileSync(file, 'utf8'));
  }

  // The names each module exports.
  const checker = program.getTypeChecker();
  const exportsOf = (symbol: ts.Symbol | undefined): ExampleTypes['exports'][string] =>
    (symbol ? checker.getExportsOfModule(symbol) : [])
      .filter(({ name }) => name !== 'default' && !name.startsWith('_') && name !== 'export=')
      .map((exported) => {
        const { name } = exported;
        const { flags } = exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
        const isValue = !!(flags & ts.SymbolFlags.Value);
        const isFunction = !!(flags & ts.SymbolFlags.Function);
        const kind = !isValue ? 'type' : isFunction && /^[A-Z]/.test(name) ? 'component' : isFunction ? 'function' : 'value';
        return { name, kind } as const;
      });
  const moduleOf = (file: string) => {
    const sourceFile = program.getSourceFile(slashes(file));
    return sourceFile && checker.getSymbolAtLocation(sourceFile);
  };
  return {
    files,
    exports: {
      '@frc-web-components/react': exportsOf(moduleOf(source('@frc-web-components/react'))),
      react: exportsOf(checker.getAmbientModules().find(({ name }) => name === '"react"') ?? moduleOf(path.join(nodeModules, '@types/react/index.d.ts'))),
    },
  };
}
