/*---------------------------------------------------------------------------------------------
*  Copyright (c) Alessandro Fragnani. All rights reserved.
*  Licensed under the GPLv3 License. See License.md in the project root for license information.
*--------------------------------------------------------------------------------------------*/

import { AutodetectProvider } from "../sidebar/autodetectProvider";
import { Providers } from "../sidebar/providers";
import { PathUtils } from "../utils/path";
import { sortProjects } from "../utils/sorter";
import { CustomProjectLocator } from "./abstractLocator";
import { VSCodeRepositoryDetector } from "./vscodeRepositoryDetector";
import { GitRepositoryDetector } from "./gitRepositoryDetector";
import { l10n, Disposable, commands, ProgressLocation, ExtensionContext } from "vscode";
import { isRemotePath, isRemoteUri } from "../utils/remote";
import { Uri, window, workspace } from "vscode";
import { MercurialRepositoryDetector } from "./mercurialRepositoryDetector";
import { SvnRepositoryDetector } from "./svnRepositoryDetector";
import { AnyRepositoryDetector } from "./anyRepositoryDetector";
import { AutodetectedProjectInfo } from "./autodetectedProjectInfo";

export class Locators implements Disposable {

    public vscLocator: CustomProjectLocator = new CustomProjectLocator("vscode", "VSCode", new VSCodeRepositoryDetector());
    public gitLocator: CustomProjectLocator = new CustomProjectLocator("git", "Git", new GitRepositoryDetector([ ".git" ]));
    public mercurialLocator: CustomProjectLocator = new CustomProjectLocator("hg", "Mercurial", new MercurialRepositoryDetector([ ".hg" ]));
    public svnLocator: CustomProjectLocator = new CustomProjectLocator("svn", "SVN", new SvnRepositoryDetector([ ".svn", "pristine" ]));
    public anyLocator: CustomProjectLocator = new CustomProjectLocator("any", "Any", new AnyRepositoryDetector([]));

    private providerManager: Providers;

    public registerCommands() {
        commands.registerCommand("projectManager.refreshVSCodeProjects", () => this.refreshProjectsByType("VSCode", this.vscLocator, this.providerManager.vscodeProvider, true, true));
        commands.registerCommand("projectManager.refreshGitProjects", () => this.refreshProjectsByType("Git", this.gitLocator, this.providerManager.gitProvider, true, true));
        commands.registerCommand("projectManager.refreshMercurialProjects", () => this.refreshProjectsByType("Mercurial", this.mercurialLocator, this.providerManager.mercurialProvider, true, true));
        commands.registerCommand("projectManager.refreshSVNProjects", () => this.refreshProjectsByType("SVN", this.svnLocator, this.providerManager.svnProvider, true, true));
        commands.registerCommand("projectManager.refreshAnyProjects", () => this.refreshProjectsByType("Any", this.anyLocator, this.providerManager.anyProvider, true, true));

        commands.registerCommand("projectManager.filterVSCodeProjects", () => this.filterProjectsByType("VSCode", this.providerManager.vscodeProvider));
        commands.registerCommand("projectManager.filterGitProjects", () => this.filterProjectsByType("Git", this.providerManager.gitProvider));
        commands.registerCommand("projectManager.filterMercurialProjects", () => this.filterProjectsByType("Mercurial", this.providerManager.mercurialProvider));
        commands.registerCommand("projectManager.filterSVNProjects", () => this.filterProjectsByType("SVN", this.providerManager.svnProvider));
        commands.registerCommand("projectManager.filterAnyProjects", () => this.filterProjectsByType("Any", this.providerManager.anyProvider));
        commands.registerCommand("projectManager.clearVSCodeProjectsFilter", () => this.clearProjectsFilter("VSCode", this.providerManager.vscodeProvider));
        commands.registerCommand("projectManager.clearGitProjectsFilter", () => this.clearProjectsFilter("Git", this.providerManager.gitProvider));
        commands.registerCommand("projectManager.clearMercurialProjectsFilter", () => this.clearProjectsFilter("Mercurial", this.providerManager.mercurialProvider));
        commands.registerCommand("projectManager.clearSVNProjectsFilter", () => this.clearProjectsFilter("SVN", this.providerManager.svnProvider));
        commands.registerCommand("projectManager.clearAnyProjectsFilter", () => this.clearProjectsFilter("Any", this.providerManager.anyProvider));

        commands.registerCommand("projectManager.findVSCodeProjects", () => this.findProjectsInView("projectsExplorerVSCode"));
        commands.registerCommand("projectManager.findGitProjects", () => this.findProjectsInView("projectsExplorerGit"));
        commands.registerCommand("projectManager.findMercurialProjects", () => this.findProjectsInView("projectsExplorerMercurial"));
        commands.registerCommand("projectManager.findSVNProjects", () => this.findProjectsInView("projectsExplorerSVN"));
        commands.registerCommand("projectManager.findAnyProjects", () => this.findProjectsInView("projectsExplorerAny"));
    }

    // Focuses the given view and toggles the inline Find input on top of the tree
    private async findProjectsInView(viewId: string) {
        const wasOpen = this.openFindViews.delete(viewId);
        await commands.executeCommand(`${viewId}.focus`);
        commands.executeCommand(wasOpen ? "list.closeFind" : "list.find");
        if (!wasOpen) {
            this.openFindViews.add(viewId);
        }
    }

    private openFindViews = new Set<string>();

    private async filterProjectsByType(projectType: string, projectProvider: AutodetectProvider) {

        const filter = await window.showInputBox({
            prompt: l10n.t("Filter {0} projects by name or path", projectType),
            value: projectProvider.getFilter(),
            placeHolder: l10n.t("Leave empty to clear the filter")
        });

        if (filter === undefined) {
            return;
        }

        this.applyFilterToProvider(projectType, projectProvider, filter);
    }

    private clearProjectsFilter(projectType: string, projectProvider: AutodetectProvider) {
        this.applyFilterToProvider(projectType, projectProvider, "");
    }

    private applyFilterToProvider(projectType: string, projectProvider: AutodetectProvider, filter: string) {
        projectProvider.setFilter(filter);
        commands.executeCommand("setContext", "projectManager.filtered" + projectType, filter !== "");
    }

    // Applies the same filter to every detected projects view (used by the Filter view input)
    public setFilterOnAllProviders(filter: string) {
        this.applyFilterToProvider("VSCode", this.providerManager.vscodeProvider, filter);
        this.applyFilterToProvider("Git", this.providerManager.gitProvider, filter);
        this.applyFilterToProvider("Mercurial", this.providerManager.mercurialProvider, filter);
        this.applyFilterToProvider("SVN", this.providerManager.svnProvider, filter);
        this.applyFilterToProvider("Any", this.providerManager.anyProvider, filter);
    }

    public getCommonFilter(): string {
        return this.providerManager.vscodeProvider.getFilter();
    }

    public dispose() {
        if (workspace.getConfiguration("projectManager").get("cacheProjectsBetweenSessions", true)) {
            return;
        }

        this.vscLocator.deleteCacheFile();
        this.gitLocator.deleteCacheFile();
        this.mercurialLocator.deleteCacheFile();
        this.svnLocator.deleteCacheFile();
        this.anyLocator.deleteCacheFile();
    }

    public setProviderManager(providerManager: Providers) {
        this.providerManager = providerManager;
    }

    // Clears the cached auto-detected projects once, when the extension version
    // changes (e.g. after an update), so stale detection results are not reused
    public clearCachesOnVersionChange(context: ExtensionContext) {

        const lastVersionKey = "projectManager.lastVersion";
        const currentVersion: string = context.extension.packageJSON.version;
        const lastVersion: string = context.globalState.get<string>(lastVersionKey, "");

        if (lastVersion === currentVersion) {
            return;
        }

        this.vscLocator.clearCache();
        this.gitLocator.clearCache();
        this.mercurialLocator.clearCache();
        this.svnLocator.clearCache();
        this.anyLocator.clearCache();

        context.globalState.update(lastVersionKey, currentVersion);
    }

    public getLocatorProjects(itemsSorted: any[], locator: CustomProjectLocator): Promise<any[]> {

        return new Promise((resolve) => {

            locator.locateProjects()
                .then(this.filterKnownDirectories.bind(this, itemsSorted))
                .then((dirList: AutodetectedProjectInfo[]) => {
                    let newItems = [];
                    newItems = dirList.map(item => {
                        return {
                            label: item.icon + " " + item.name,
                            description: item.fullPath
                        };
                    });

                    newItems = this.sortGroupedList(newItems);
                    resolve(itemsSorted.concat(newItems));
                });
        });
    }

    public sortGroupedList(items): any[] {
        if (workspace.getConfiguration("projectManager").get("groupList", false)) {
            return this.sortProjectList(items);
        } else {
            return items;
        }
    }

    public sortProjectList(items): any[] {
        let itemsToShow = PathUtils.expandHomePaths(items);
        itemsToShow = this.removeRootPath(itemsToShow);
        const checkInvalidPath: boolean = workspace.getConfiguration("projectManager").get("checkInvalidPathsBeforeListing", true);
        if (checkInvalidPath) {
            itemsToShow = PathUtils.indicateInvalidPaths(itemsToShow);
        }
        const newItemsSorted = sortProjects(itemsToShow);
        return newItemsSorted;
    }

    public refreshProjectsByType(projectType: string, locator: CustomProjectLocator, projectProvider: AutodetectProvider, showMessage?: boolean, forceRefresh?: boolean) {
        window.withProgress({
            location: ProgressLocation.Notification,
            title: l10n.t("Refreshing Projects"),
            cancellable: false
        }, async (progress) => {
            progress.report({ increment: 50, message: projectType });
            const result = await locator.refreshProjects(forceRefresh);

            if (result || forceRefresh) {
                progress.report({ increment: 50, message: projectType });
                projectProvider.refresh();
                projectProvider.showTreeView();
            }
        }).then(async () => {
            if (showMessage) {
                await this.delay(1000);
                window.showInformationMessage(l10n.t("{0} projects have been refreshed!", projectType));
            }
        });
    }

    private removeRootPath(items: any[]): any[] {
        // if (!vscode.workspace.rootPath) {
        const workspace0 = workspace.workspaceFile ? workspace.workspaceFile :
            workspace.workspaceFolders ? workspace.workspaceFolders[ 0 ].uri :
                undefined;

        if (!workspace0 || !workspace.getConfiguration("projectManager").get("removeCurrentProjectFromList")) {
            return items;
        } else {
            if (isRemoteUri(workspace0)) {
                return items.filter(value => {
                    if (!isRemotePath(value.description)) { return value; }

                    const uriElement = Uri.parse(value.description);
                    if (uriElement.path !== workspace0.path) {
                        return value;
                    }
                });
            } else {
                return items.filter(value => value.description.toString().toLowerCase() !== workspace.rootPath.toLowerCase());
            }
        }
    }

    // Filters out any newDirectories entries that are present in knownDirectories.
    private filterKnownDirectories(knownDirectories: any[], newDirectories: any[]): Promise<any[]> {
        if (knownDirectories) {
            newDirectories = newDirectories.filter(item =>
                !knownDirectories.some(sortedItem =>
                    PathUtils.expandHomePath(sortedItem.description).toLowerCase() === PathUtils.expandHomePath(item.fullPath).toLowerCase()));
        }

        return Promise.resolve(newDirectories);
    }

    private async delay(ms: number) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

}
