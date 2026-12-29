/*---------------------------------------------------------------------------------------------
*  Copyright (c) Alessandro Fragnani. All rights reserved.
*  Licensed under the GPLv3 License. See License.md in the project root for license information.
*--------------------------------------------------------------------------------------------*/

import path = require("path");
import * as assert from "assert";
import { buildFolderTree } from "../../utils/folderTree";
import { AutodetectedProjectInfo } from "../../autodetect/autodetectedProjectInfo";

function project(fullPath: string, name?: string): AutodetectedProjectInfo {
    return {
        name: name ?? path.basename(fullPath),
        fullPath,
        icon: "git"
    };
}

suite("folderTree", () => {

    const base = path.join("home", "dev");
    const baseFolders = [ base ];

    test("projects directly inside a base folder stay at root", () => {
        const tree = buildFolderTree([
            project(path.join(base, "alpha")),
            project(path.join(base, "beta"))
        ], baseFolders);

        assert.strictEqual(tree.folders.length, 0);
        assert.deepStrictEqual(tree.projects.map(item => item.name), [ "alpha", "beta" ]);
    });

    test("projects in subfolders are grouped by directory", () => {
        const tree = buildFolderTree([
            project(path.join(base, "work", "alpha")),
            project(path.join(base, "work", "beta")),
            project(path.join(base, "personal", "gamma"))
        ], baseFolders);

        assert.deepStrictEqual(tree.folders.map(folder => folder.name), [ "personal", "work" ]);
        const work = tree.folders.find(folder => folder.name === "work");
        assert.deepStrictEqual(work.projects.map(item => item.name), [ "alpha", "beta" ]);
    });

    test("nested directories produce nested folder nodes", () => {
        const tree = buildFolderTree([
            project(path.join(base, "a", "b", "c", "proj"))
        ], baseFolders);

        assert.strictEqual(tree.folders.length, 1);
        const a = tree.folders[0];
        assert.strictEqual(a.name, "a");
        assert.strictEqual(a.fullPath, path.join(base, "a"));
        const b = a.subfolders[0];
        assert.strictEqual(b.name, "b");
        const c = b.subfolders[0];
        assert.strictEqual(c.name, "c");
        assert.deepStrictEqual(c.projects.map(item => item.name), [ "proj" ]);
    });

    test("projects outside all base folders stay at root", () => {
        const tree = buildFolderTree([
            project(path.join("elsewhere", "orphan"))
        ], baseFolders);

        assert.strictEqual(tree.folders.length, 0);
        assert.strictEqual(tree.projects.length, 1);
    });

    test("folders and root projects coexist", () => {
        const tree = buildFolderTree([
            project(path.join(base, "work", "alpha")),
            project(path.join(base, "toplevel"))
        ], baseFolders);

        assert.strictEqual(tree.folders.length, 1);
        assert.strictEqual(tree.folders[0].name, "work");
        assert.deepStrictEqual(tree.projects.map(item => item.name), [ "toplevel" ]);
    });

    test("workspace files are grouped by containing directory", () => {
        const tree = buildFolderTree([
            project(path.join(base, "workspaces", "docs.alpha.code-workspace"), "docs.alpha"),
            project(path.join(base, "docs.beta.code-workspace"), "docs.beta")
        ], baseFolders);

        assert.strictEqual(tree.folders.length, 1);
        assert.strictEqual(tree.folders[0].name, "workspaces");
        assert.deepStrictEqual(tree.projects.map(item => item.name), [ "docs.beta" ]);
    });

    test("the longest matching base folder wins", () => {
        const nested = path.join(base, "nested");
        const tree = buildFolderTree([
            project(path.join(nested, "sub", "proj"))
        ], [ base, nested ]);

        assert.strictEqual(tree.folders.length, 1);
        assert.strictEqual(tree.folders[0].name, "sub");
    });
});
