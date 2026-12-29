/*---------------------------------------------------------------------------------------------
*  Copyright (c) Alessandro Fragnani. All rights reserved.
*  Licensed under the GPLv3 License. See License.md in the project root for license information.
*--------------------------------------------------------------------------------------------*/

import * as path from "path";
import { AutodetectedProjectInfo } from "../autodetect/autodetectedProjectInfo";

export interface FolderTreeNode {
    name: string;
    fullPath: string;
    subfolders: FolderTreeNode[];
    projects: AutodetectedProjectInfo[];
}

export interface FolderTree {
    folders: FolderTreeNode[];
    projects: AutodetectedProjectInfo[];
}

/**
 * Groups the detected projects by their folder hierarchy relative to the
 * configured base folders. Projects located directly inside a base folder are
 * kept at the root level.
 */
export function buildFolderTree(projects: AutodetectedProjectInfo[], baseFolders: string[]): FolderTree {

    const root: FolderTreeNode = {
        name: "",
        fullPath: "",
        subfolders: [],
        projects: []
    };

    for (const project of projects) {
        const projectDir = path.dirname(project.fullPath);
        const segments = relativeSegments(projectDir, baseFolders);

        if (segments.length === 0) {
            root.projects.push(project);
            continue;
        }

        let node = root;
        for (const segment of segments) {
            let subfolder = node.subfolders.find(folder => folder.name === segment);
            if (!subfolder) {
                subfolder = {
                    name: segment,
                    fullPath: node === root ? path.join(matchingBaseFolder(projectDir, baseFolders) ?? "", segment)
                        : path.join(node.fullPath, segment),
                    subfolders: [],
                    projects: []
                };
                node.subfolders.push(subfolder);
            }
            node = subfolder;
        }
        node.projects.push(project);
    }

    sortFolderTree(root);

    return {
        folders: root.subfolders,
        projects: root.projects
    };
}

function sortFolderTree(node: FolderTreeNode): void {
    node.subfolders.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
    node.projects.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
    node.subfolders.forEach(sortFolderTree);
}

function relativeSegments(projectDir: string, baseFolders: string[]): string[] {
    const baseFolder = matchingBaseFolder(projectDir, baseFolders);
    if (!baseFolder) {
        return [];
    }

    const relative = path.relative(baseFolder, projectDir);
    if (relative === "" || relative === ".") {
        return [];
    }

    return relative.split(path.sep).filter(segment => segment.length > 0);
}

function matchingBaseFolder(projectDir: string, baseFolders: string[]): string | undefined {
    return baseFolders
        .filter(baseFolder => {
            const normalized = baseFolder.endsWith(path.sep) ? baseFolder.slice(0, -1) : baseFolder;
            return projectDir === normalized || projectDir.startsWith(normalized + path.sep);
        })
        .sort((a, b) => b.length - a.length)[0];
}
