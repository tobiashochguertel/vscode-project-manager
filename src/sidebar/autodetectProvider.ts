/*---------------------------------------------------------------------------------------------
*  Copyright (c) Alessandro Fragnani. All rights reserved.
*  Licensed under the GPLv3 License. See License.md in the project root for license information.
*--------------------------------------------------------------------------------------------*/

import * as vscode from "vscode";
import { CustomProjectLocator } from "../autodetect/abstractLocator";
import { AutodetectedProjectInfo } from "../autodetect/autodetectedProjectInfo";
import { FolderNode, ProjectNode, TagNode, NoTagNode } from "./nodes";
import { Container } from "../core/container";
import { addParentFolderToDuplicates } from "../utils/path";
import { getGitBranch } from "../utils/git";
import { buildFolderTree, FolderTreeNode } from "../utils/folderTree";
import { NO_TAGS_DEFINED } from "./constants";
import { StorageProvider } from "./storageProvider";
import { matchesProjectFilter } from "../utils/projectFilter";

interface DetectedProjectDetail {
    name: string;
    parent?: string;
    path: string;
    icon: string;
    tags: string[];
}

export class AutodetectProvider implements vscode.TreeDataProvider<ProjectNode | TagNode | FolderNode> {

    public readonly onDidChangeTreeData: vscode.Event<ProjectNode | TagNode | FolderNode | void>;

    private projectSource: CustomProjectLocator;
    private filterText: string = "";
    private internalOnDidChangeTreeData: vscode.EventEmitter<ProjectNode | TagNode | FolderNode | void> = new vscode.EventEmitter<ProjectNode | TagNode | FolderNode | void>();

    constructor(projectSource: CustomProjectLocator) {
        this.projectSource = projectSource;
        this.onDidChangeTreeData = this.internalOnDidChangeTreeData.event;
    }

    public refresh(): void {
        this.internalOnDidChangeTreeData.fire();
    }

    public getFilter(): string {
        return this.filterText;
    }

    public setFilter(filter: string): void {
        this.filterText = filter;
        this.refresh();
    }

    public getTreeItem(element: ProjectNode | TagNode | FolderNode): vscode.TreeItem {
        return element;
    }

    public getChildren(element?: ProjectNode | TagNode | FolderNode): Thenable<(ProjectNode | TagNode | FolderNode)[]> {

        return new Promise(resolve => {

            if (element instanceof TagNode) {
                const tagId = (element.label as string) || (element.description as string);
                resolve(this.getProjectNodesByTag(tagId === NO_TAGS_DEFINED ? "" : tagId));
                return;
            }

            if (element instanceof FolderNode) {
                resolve(this.getFolderChildren(element.item));
                return;
            }

            if (element) {
                resolve([]);
                return;
            }

            // ROOT
            const groupBy = vscode.workspace.getConfiguration("projectManager").get<string>(`${this.projectSource.kind}.groupBy`, "none");

            if (groupBy === "tags") {
                resolve(this.getTagNodes());
                return;
            }

            if (groupBy === "folders") {
                const tree = buildFolderTree(
                    this.projectSource.getProjectList().filter(project => matchesProjectFilter(project, this.filterText)),
                    this.projectSource.getBaseFolders());
                resolve([
                    ...tree.folders.map(folder => new FolderNode(folder, vscode.TreeItemCollapsibleState.Collapsed)),
                    ...this.buildProjectNodes(this.getSortedProjectList(tree.projects))
                ]);
                return;
            }

            resolve(this.getProjectNodes());
        });
    }

    private getTagNodes(): (ProjectNode | TagNode)[] {

        const projectList = this.getSortedProjectList();

        const tags = new Set<string>();
        let hasUntaggedProjects = false;
        for (const project of projectList) {
            if (project.tags.length === 0) {
                hasUntaggedProjects = true;
                continue;
            }
            project.tags.forEach(tag => tags.add(tag));
        }

        if (tags.size === 0) {
            return this.getProjectNodes();
        }

        const tagsCollapseBehavior = vscode.workspace.getConfiguration("projectManager").get<string>("tags.collapseItems", "startExpanded");

        const nodes: TagNode[] = Array.from(tags).sort().map(tag =>
            new TagNode(tag, StorageProvider.getTagCollapsibleState(tag, tagsCollapseBehavior)));

        if (hasUntaggedProjects) {
            nodes.push(new NoTagNode(NO_TAGS_DEFINED,
                StorageProvider.getTagCollapsibleState(NO_TAGS_DEFINED, tagsCollapseBehavior)));
        }

        return nodes;
    }

    private getProjectNodesByTag(tag: string): ProjectNode[] {
        const projectList = this.getSortedProjectList()
            .filter(project => tag === "" ? project.tags.length === 0 : project.tags.includes(tag));
        return this.buildProjectNodes(projectList);
    }

    private getFolderChildren(folder: FolderTreeNode): (ProjectNode | FolderNode)[] {
        return [
            ...folder.subfolders.map(subfolder => new FolderNode(subfolder, vscode.TreeItemCollapsibleState.Collapsed)),
            ...this.buildProjectNodes(this.getSortedProjectList(folder.projects))
        ];
    }

    private getProjectNodes(): ProjectNode[] {
        return this.buildProjectNodes(this.getSortedProjectList());
    }

    private getSortedProjectList(projects?: AutodetectedProjectInfo[]): DetectedProjectDetail[] {

        const projectList = (projects ?? this.projectSource.getProjectList())
            .filter(project => matchesProjectFilter(project, this.filterText))
            .map(project => <DetectedProjectDetail>{
            name: project.name,
            path: project.fullPath,
            icon: project.icon,
            tags: project.tags ?? []
        });

        projectList.sort((n1, n2) => {
            if (n1.name.toLowerCase() > n2.name.toLowerCase()) {
                return 1;
            }
            if (n1.name.toLowerCase() < n2.name.toLowerCase()) {
                return -1;
            }
            return 0;
        });

        const projectsWithParent = addParentFolderToDuplicates(projectList.map(project => <AutodetectedProjectInfo>{
            name: project.name,
            fullPath: project.path,
            icon: project.icon
        }));

        for (const project of projectList) {
            const withParent = projectsWithParent.find(item => item.path === project.path);
            if (withParent) {
                project.parent = withParent.parent;
            }
        }

        return projectList;
    }

    private buildProjectNodes(projects: DetectedProjectDetail[]): ProjectNode[] {

        const nodes: ProjectNode[] = [];
        const showGitBranch = vscode.workspace.getConfiguration("projectManager").get<string>("git.showBranchName", "never");

        for (const dirinfo of projects) {

            let detail = dirinfo.parent;
            if (showGitBranch === "always" || showGitBranch === "onlyInSideBar") {
                const gitBranch = getGitBranch(dirinfo.path);
                if (gitBranch) {
                    detail = detail ? `${detail} | ${gitBranch}` : gitBranch;
                }
            }

            nodes.push(new ProjectNode(dirinfo.name, vscode.TreeItemCollapsibleState.None,
                dirinfo.icon, {
                    name: dirinfo.name,
                    detail: detail,
                    path: dirinfo.path
                }, {
                    command: "_projectManager.open",
                    title: "",
                    arguments: [ dirinfo.path, dirinfo.name ],
                }, dirinfo.tags));
        }

        return nodes;

    }

    public async showTreeView(): Promise<void> {

        // The "auto-detected" views depends if some project have been detected
        if (!this.projectSource.isAlreadyLocated()) {
            await this.projectSource.locateProjects();
        }

        const projectList = this.projectSource.getProjectList();
        if (this.projectSource.displayName === "Git") {
            const hideGitWelcome = Container.context.globalState.get<boolean>("hideGitWelcome", false);
            vscode.commands.executeCommand("setContext", "projectManager.canShowTreeView" + this.projectSource.displayName,
                projectList.length > 0 || !hideGitWelcome);
        } else {
            vscode.commands.executeCommand("setContext", "projectManager.canShowTreeView" + this.projectSource.displayName,
                projectList.length > 0);
        }
        return;
    }

}
