/*---------------------------------------------------------------------------------------------
*  Copyright (c) Alessandro Fragnani. All rights reserved.
*  Licensed under the GPLv3 License. See License.md in the project root for license information.
*--------------------------------------------------------------------------------------------*/

import * as assert from "assert";
import { matchesProjectFilter } from "../../utils/projectFilter";
import { AutodetectedProjectInfo } from "../../autodetect/autodetectedProjectInfo";

function project(name: string, fullPath: string): AutodetectedProjectInfo {
    return { name, fullPath, icon: "favicon" };
}

suite("projectFilter Test Suite", () => {

    test("empty filter matches everything", () => {
        assert.strictEqual(matchesProjectFilter(project("alfa", "/tmp/alfa"), ""), true);
    });

    test("matches project name, case insensitive", () => {
        assert.strictEqual(matchesProjectFilter(project("Docs.Alfa", "/tmp/alfa"), "docs"), true);
    });

    test("matches project path", () => {
        assert.strictEqual(matchesProjectFilter(project("alfa", "/work/dev/vscode-projects/alfa.code-workspace"), "vscode-projects"), true);
    });

    test("does not match unrelated text", () => {
        assert.strictEqual(matchesProjectFilter(project("alfa", "/tmp/alfa"), "beta"), false);
    });

    test("partial name match", () => {
        assert.strictEqual(matchesProjectFilter(project("alfaproject", "/tmp/x"), "fa"), true);
    });
});
