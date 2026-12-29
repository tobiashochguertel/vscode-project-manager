/*---------------------------------------------------------------------------------------------
*  Copyright (c) Alessandro Fragnani. All rights reserved.
*  Licensed under the GPLv3 License. See License.md in the project root for license information.
*--------------------------------------------------------------------------------------------*/

import * as vscode from "vscode";
import { l10n } from "vscode";
import { Locators } from "../autodetect/locators";

export class FilterViewProvider implements vscode.WebviewViewProvider {

    public static readonly viewType = "projectManagerFilterView";

    private view?: vscode.WebviewView;

    constructor(private locators: Locators) { }

    public resolveWebviewView(webviewView: vscode.WebviewView): void {

        this.view = webviewView;
        webviewView.webview.options = {
            enableScripts: true
        };
        webviewView.webview.html = this.getHtml();

        webviewView.webview.onDidReceiveMessage(message => {
            switch (message.type) {
                case "filter":
                    this.locators.setFilterOnAllProviders(message.value ?? "");
                    return;
                case "ready":
                    webviewView.webview.postMessage({ type: "filter", value: this.locators.getCommonFilter() });
                    return;
            }
        });
    }

    // Updates the input when the filter is set elsewhere (e.g. the Filter command)
    public updateFilterText(filter: string): void {
        this.view?.webview.postMessage({ type: "filter", value: filter });
    }

    private getHtml(): string {

        const nonce = getNonce();
        const placeholder = l10n.t("Filter projects by name, path or tags");

        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>
        html, body {
            margin: 0;
            padding: 0;
        }
        body {
            padding: 4px 8px;
            box-sizing: border-box;
        }
        .filter-box {
            display: flex;
            align-items: center;
            width: 100%;
            height: 22px;
            box-sizing: border-box;
            background: var(--vscode-input-background);
            color: var(--vscode-input-foreground);
            border: 1px solid var(--vscode-input-border, var(--vscode-contrastBorder, transparent));
            border-radius: 4px;
        }
        .filter-box:focus-within {
            border-color: var(--vscode-focusBorder);
            outline: 1px solid var(--vscode-focusBorder);
            outline-offset: -1px;
        }
        .filter-icon {
            flex: none;
            display: flex;
            align-items: center;
            padding: 0 4px 0 6px;
            color: var(--vscode-input-placeholderForeground);
        }
        input {
            flex: 1;
            min-width: 0;
            height: 100%;
            padding: 0 4px;
            border: none;
            outline: none;
            background: transparent;
            color: inherit;
            font-family: var(--vscode-font-family);
            font-size: var(--vscode-font-size);
        }
        input::placeholder {
            color: var(--vscode-input-placeholderForeground);
        }
        button {
            display: none;
            flex: none;
            align-items: center;
            justify-content: center;
            width: 20px;
            height: 100%;
            margin-right: 2px;
            border: none;
            border-radius: 3px;
            cursor: pointer;
            background: transparent;
            color: var(--vscode-icon-foreground);
            font-size: 13px;
            line-height: 1;
        }
        .filter-box.has-text button {
            display: flex;
        }
        button:hover {
            background: var(--vscode-toolbar-hoverBackground);
        }
    </style>
</head>
<body>
    <div class="filter-box" id="filterBox">
        <span class="filter-icon">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                <path d="M11.742 10.344a6.5 6.5 0 1 0-1.397 1.398h-.001c.03.04.062.078.098.115l3.85 3.85a1 1 0 0 0 1.415-1.414l-3.85-3.85a1.007 1.007 0 0 0-.115-.1zM12 6.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0z"/>
            </svg>
        </span>
        <input id="filterInput" type="text" placeholder="${placeholder}" />
        <button id="clearButton" title="Clear">&#10005;</button>
    </div>
    <script nonce="${nonce}">
        const vscode = acquireVsCodeApi();
        const filterBox = document.getElementById("filterBox");
        const input = document.getElementById("filterInput");

        input.addEventListener("input", () => {
            filterBox.classList.toggle("has-text", input.value !== "");
            vscode.postMessage({ type: "filter", value: input.value });
        });
        document.getElementById("clearButton").addEventListener("click", () => {
            input.value = "";
            filterBox.classList.remove("has-text");
            input.focus();
            vscode.postMessage({ type: "filter", value: "" });
        });
        window.addEventListener("message", event => {
            if (event.data.type === "filter") {
                input.value = event.data.value;
                filterBox.classList.toggle("has-text", event.data.value !== "");
            }
        });
        vscode.postMessage({ type: "ready" });
    </script>
</body>
</html>`;
    }
}

function getNonce() {
    let text = "";
    const possible = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    for (let i = 0; i < 32; i++) {
        text += possible.charAt(Math.floor(Math.random() * possible.length));
    }
    return text;
}
