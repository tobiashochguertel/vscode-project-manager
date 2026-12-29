/*---------------------------------------------------------------------------------------------
*  Copyright (c) Alessandro Fragnani. All rights reserved.
*  Licensed under the GPLv3 License. See License.md in the project root for license information.
*--------------------------------------------------------------------------------------------*/

import { AutodetectedProjectInfo } from "../autodetect/autodetectedProjectInfo";

export function matchesProjectFilter(project: AutodetectedProjectInfo, filterText: string): boolean {
    if (!filterText) {
        return true;
    }

    const filter = filterText.toLowerCase();
    return project.name.toLowerCase().includes(filter)
        || project.fullPath.toLowerCase().includes(filter)
        || (project.tags ?? []).some(tag => tag.toLowerCase().includes(filter));
}
