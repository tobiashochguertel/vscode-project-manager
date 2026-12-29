/*---------------------------------------------------------------------------------------------
*  Copyright (c) Alessandro Fragnani. All rights reserved.
*  Licensed under the GPLv3 License. See License.md in the project root for license information.
*--------------------------------------------------------------------------------------------*/

import fs = require("fs");
import path = require("path");
import os = require("os");
import * as assert from "assert";
import { readProjectTags, writeProjectTags } from "../../utils/projectTags";

suite("projectTags", () => {

    let tempDir: string;

    setup(() => {
        tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "project-tags-test-"));
    });

    teardown(() => {
        if (fs.existsSync(tempDir)) {
            fs.rmSync(tempDir, { recursive: true, force: true });
        }
    });

    function workspaceFile(name = "project.code-workspace", content?: string): string {
        const filePath = path.join(tempDir, name);
        fs.writeFileSync(filePath, content ?? `{
            "folders": [{ "path": "." }]
        }`);
        return filePath;
    }

    test("readProjectTags reads tags from .code-workspace file", () => {
        const filePath = workspaceFile("project.code-workspace", `{
            "folders": [{ "path": "." }],
            "tags": ["docs", "work"]
        }`);

        assert.deepStrictEqual(readProjectTags(filePath), [ "docs", "work" ]);
    });

    test("readProjectTags tolerates comments and trailing commas", () => {
        const filePath = workspaceFile("project.code-workspace", `{
            // workspace comment
            "folders": [{ "path": "." }],
            "tags": ["docs",],
        }`);

        assert.deepStrictEqual(readProjectTags(filePath), [ "docs" ]);
    });

    test("readProjectTags returns empty array when no tags exist", () => {
        const filePath = workspaceFile();
        assert.deepStrictEqual(readProjectTags(filePath), []);
    });

    test("readProjectTags ignores non-string tag entries", () => {
        const filePath = workspaceFile("project.code-workspace", `{
            "tags": ["docs", 42, null]
        }`);

        assert.deepStrictEqual(readProjectTags(filePath), [ "docs" ]);
    });

    test("readProjectTags reads projectManager.projectTags from .vscode/settings.json", () => {
        const projectDir = path.join(tempDir, "my-project");
        fs.mkdirSync(path.join(projectDir, ".vscode"), { recursive: true });
        fs.writeFileSync(path.join(projectDir, ".vscode", "settings.json"), `{
            "projectManager.projectTags": ["git-project"]
        }`);

        assert.deepStrictEqual(readProjectTags(projectDir), [ "git-project" ]);
    });

    test("readProjectTags returns empty array for folders without .vscode/settings.json", () => {
        assert.deepStrictEqual(readProjectTags(tempDir), []);
    });

    test("writeProjectTags adds tags to existing .code-workspace preserving comments", () => {
        const filePath = workspaceFile("project.code-workspace", `{
            // keep me
            "folders": [{ "path": "." }]
        }`);

        assert.strictEqual(writeProjectTags(filePath, [ "docs" ]), true);
        assert.deepStrictEqual(readProjectTags(filePath), [ "docs" ]);

        const content = fs.readFileSync(filePath, "utf8");
        assert.ok(content.includes("// keep me"));
    });

    test("writeProjectTags updates existing tags in .code-workspace", () => {
        const filePath = workspaceFile("project.code-workspace", `{
            "folders": [{ "path": "." }],
            "tags": ["old"]
        }`);

        assert.strictEqual(writeProjectTags(filePath, [ "new", "tags" ]), true);
        assert.deepStrictEqual(readProjectTags(filePath), [ "new", "tags" ]);
    });

    test("writeProjectTags creates .vscode/settings.json for folder projects", () => {
        const projectDir = path.join(tempDir, "folder-project");
        fs.mkdirSync(projectDir);

        assert.strictEqual(writeProjectTags(projectDir, [ "git" ]), true);
        assert.deepStrictEqual(readProjectTags(projectDir), [ "git" ]);
    });

    test("writeProjectTags merges into existing settings.json", () => {
        const projectDir = path.join(tempDir, "settings-project");
        fs.mkdirSync(path.join(projectDir, ".vscode"), { recursive: true });
        const settingsFile = path.join(projectDir, ".vscode", "settings.json");
        fs.writeFileSync(settingsFile, `{
            "editor.tabSize": 2
        }`);

        assert.strictEqual(writeProjectTags(projectDir, [ "svn" ]), true);

        const parsed = JSON.parse(fs.readFileSync(settingsFile, "utf8"));
        assert.strictEqual(parsed["editor.tabSize"], 2);
        assert.deepStrictEqual(readProjectTags(projectDir), [ "svn" ]);
    });
});
