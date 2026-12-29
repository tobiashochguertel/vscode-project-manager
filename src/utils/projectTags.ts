/*---------------------------------------------------------------------------------------------
*  Copyright (c) Alessandro Fragnani. All rights reserved.
*  Licensed under the GPLv3 License. See License.md in the project root for license information.
*--------------------------------------------------------------------------------------------*/

import * as fs from "fs";
import * as path from "path";
import { applyEdits, modify, parse } from "jsonc-parser";

const WORKSPACE_FILE_EXTENSION = ".code-workspace";

/**
 * Reads the tags associated with an auto-detected project.
 *
 * Tag storage:
 * - `.code-workspace` files: a top-level `"tags"` array inside the file itself.
 *   VS Code ignores unknown top-level keys, so the tags travel with the project.
 * - Project folders: the `projectManager.projectTags` array inside `.vscode/settings.json`.
 *   A dedicated key is used because `projectManager.tags` already defines the
 *   global tag vocabulary.
 *
 * Returns an empty array when no tag source exists or the file cannot be parsed.
 */
export function readProjectTags(projectPath: string): string[] {
    const filePath = getTagsSourceFile(projectPath);
    if (!filePath || !fs.existsSync(filePath)) {
        return [];
    }

    try {
        const content = fs.readFileSync(filePath, "utf8");
        const parsed = parse(content, [], { allowTrailingComma: true, disallowComments: false });
        const tags = isWorkspaceFile(projectPath)
            ? parsed?.tags
            : parsed?.projectManager?.projectTags ?? parsed?.[ "projectManager.projectTags" ];
        if (!Array.isArray(tags)) {
            return [];
        }
        return tags.filter(tag => typeof tag === "string");
    } catch {
        return [];
    }
}

/**
 * Writes the tags associated with an auto-detected project, preserving the
 * file's comments and formatting.
 *
 * For `.code-workspace` files the top-level `"tags"` key is updated. For project
 * folders, `projectManager.projectTags` inside `.vscode/settings.json` is updated
 * (the file — and `.vscode` itself — is created when missing).
 *
 * Returns `true` when the tags were persisted.
 */
export function writeProjectTags(projectPath: string, tags: string[]): boolean {
    const filePath = getTagsSourceFile(projectPath, true);
    if (!filePath) {
        return false;
    }

    const jsonPath = isWorkspaceFile(projectPath) ? [ "tags" ] : [ "projectManager", "projectTags" ];

    let content = "";
    if (fs.existsSync(filePath)) {
        content = fs.readFileSync(filePath, "utf8");
    }

    const formattingOptions = { insertSpaces: true, tabSize: 4 };
    const edits = modify(content, jsonPath, tags, { formattingOptions });
    fs.writeFileSync(filePath, applyEdits(content, edits), { encoding: "utf8" });
    return true;
}

function isWorkspaceFile(projectPath: string): boolean {
    return projectPath.toLowerCase().endsWith(WORKSPACE_FILE_EXTENSION);
}

function getTagsSourceFile(projectPath: string, forWriting = false): string | undefined {
    if (isWorkspaceFile(projectPath)) {
        return projectPath;
    }
    const settingsFile = path.join(projectPath, ".vscode", "settings.json");
    if (forWriting && !fs.existsSync(path.dirname(settingsFile))) {
        fs.mkdirSync(path.dirname(settingsFile), { recursive: true });
    }
    return settingsFile;
}
