/*
 * Public API Surface of shared-ui
 */

import {EnvironmentProviders, makeEnvironmentProviders} from '@angular/core';
import {FileUploadService} from './lib/services/file-upload.service';
import {ConfirmationService} from './lib/services/confirmation.service';
import {InputService} from './lib/services/input.service';
import {ProgressWindowService} from './lib/progress-window/progress-window.service';
import {NotificationDisplayService} from './lib/services/notification-display.service';
import {MessageDetailsDialogService} from './lib/message-details-dialog/message-details-dialog.service';
import {MessageListenerService} from './lib/services/message-listener.service';
import { provideMmSharedServices } from '@meshmakers/shared-services';

export * from './lib/list-view/list-view.component';
export * from './lib/list-view/list-view-filters.directive';
export * from './lib/list-view/list-view-empty-actions.directive';
export * from './lib/upload-file-dialog/upload-file-dialog.component';
export * from './lib/upload-file-dialog/upload-file-dialog.messages';
export * from './lib/input-dialog/input-dialog.component';
export * from './lib/input-dialog/input-dialog.messages';
export * from './lib/tree/tree.component';
export * from './lib/tree/tree-paging-item';
export * from './lib/base-form/base-form.component';
export * from './lib/base-tree-detail/base-tree-detail.component';
export * from './lib/progress-window/progress-window.component';
export * from './lib/progress-window/progress-window.service';
export * from './lib/progress-window/progress-window.messages';
export * from './lib/operation-progress/operation-progress.model';
export * from './lib/operation-progress/operation-progress.messages';
export * from './lib/operation-progress/operation-progress.component';
export * from './lib/operation-progress/operation-progress-window.component';
export * from './lib/operation-progress/operation-progress-window.service';
export * from './lib/confirmation-window/confirmation-window.component';
export * from './lib/confirmation-window/confirmation-window.messages';
export * from './lib/data-sources/data-source-typed';
export * from './lib/data-sources/data-source-base';
export * from './lib/data-sources/hierarchy-data-source';
export * from './lib/data-sources/hierarchy-data-source-base';
export * from './lib/directives/mm-list-view-data-binding.directive';
export * from './lib/pipes/pascal-case.pipe';
export * from './lib/pipes/bytes-to-size.pipe';
export * from './lib/models/fetchResult';
export * from './lib/models/query-page-limit';
export * from './lib/models/progressValue';
export * from './lib/models/node-dropped-event';
export * from './lib/models/importStrategyDto';
export * from './lib/models/confirmation';
export * from './lib/services/file-upload.service';
export * from './lib/services/confirmation.service';
export * from './lib/services/input.service';
export * from './lib/services/notification-display.service';
export * from './lib/services/notification-display.messages';
export * from './lib/services/message-listener.service';
export * from './lib/services/list-state.service';
export * from './lib/message-details-dialog/message-details-dialog.component';
export * from './lib/message-details-dialog/message-details-dialog.service';
export * from './lib/message-details-dialog/message-details-dialog.messages';
export * from './lib/entity-select-input/entity-select-input.component';
export * from './lib/entity-select-dialog/entity-select-dialog.component';
export * from './lib/entity-select-dialog/entity-select-dialog.service';
export * from './lib/entity-select-dialog/entity-select-dialog-data-source';
export * from './lib/list-view/list-view.model';
export * from './lib/list-view/list-view-row-actions';
export * from './lib/list-view/list-view-export';
export * from './lib/list-view/list-view-csv';
export * from './lib/danger-confirmation/danger-confirmation.model';
export * from './lib/danger-confirmation/danger-confirmation-window.component';
export * from './lib/dialog-actions/dialog-actions.directive';
export * from './lib/guards/unsaved-changes.interface';
export * from './lib/guards/unsaved-changes.guard';
export * from './lib/guards/unsaved-changes.directive';
export * from './lib/save-as-dialog';
export * from './lib/time-range-picker';
export * from './lib/cron-builder';
export * from './lib/copyable-text/copyable-text.component';
export * from './lib/copyable-text/copyable-text.messages';
export * from './lib/import-strategy-dialog/import-strategy-dialog.component';
export * from './lib/import-strategy-dialog/import-strategy-dialog.service';
export * from './lib/import-strategy-dialog/import-strategy-dialog.messages';
export * from './lib/services/window-state.service';
export * from './lib/services/in-app-history.service';
export * from './lib/actions';
export * from './lib/octobot/octobot.component';
export * from './lib/empty-state/empty-state.component';
export * from './lib/i18n';

import { EntitySelectDialogService } from './lib/entity-select-dialog/entity-select-dialog.service';
import { SaveAsDialogService } from './lib/save-as-dialog';
import { ImportStrategyDialogService } from './lib/import-strategy-dialog/import-strategy-dialog.service';
import { provideInAppHistory } from './lib/services/in-app-history.service';

export function provideMmSharedUi(): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideMmSharedServices(),
    FileUploadService,
    ConfirmationService,
    InputService,
    ProgressWindowService,
    NotificationDisplayService,
    MessageListenerService,
    MessageDetailsDialogService,
    EntitySelectDialogService,
    SaveAsDialogService,
    ImportStrategyDialogService,
    provideInAppHistory(),
  ]);
}


