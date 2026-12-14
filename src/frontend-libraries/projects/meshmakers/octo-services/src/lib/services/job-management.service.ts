import {Injectable, inject} from '@angular/core';
import {MessageService} from '@meshmakers/shared-services';
import {ProgressValue} from '../shared/progress-value';
import {ProgressWindowService} from '../shared/progress-window.service';
import {Subject} from 'rxjs';
import {BotService} from './bot-service';
import {injectOctoServicesT} from '../texts/octo-services-texts';

@Injectable({
  providedIn: 'root'
})
export class JobManagementService {
  private readonly botService = inject(BotService);
  private readonly messageService = inject(MessageService);
  private readonly progressWindowService = inject(ProgressWindowService);
  private readonly t = injectOctoServicesT();


  public async downloadJobResult(tenantId: string, jobId: string, fileName: string): Promise<void> {
    this.messageService.showInformation(this.t('downloadInitialized'));


    const blob = await this.botService.downloadJobResultBinary(tenantId, jobId);
    if (blob) {
      const downloadURL = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadURL;
      link.download = fileName;
      link.click();
    }
  }


  /**
   * Polls a job until it ends and shows its error on failure.
   * @param formatErrorDetails optional formatter for the failure text, e.g. to append an explanation
   *   of known message codes (the Studio explains the SECRET compiler messages of a CK import, AB#5544).
   */
  public async waitForJob(
    jobId: string,
    title: string,
    operation: string,
    formatErrorDetails?: (details: string) => string
  ): Promise<boolean> {
    let cancelled = false;
    const progressSubject = new Subject<ProgressValue>();
    const progressDialog = this.progressWindowService.showIndeterminateProgress(
      title,
      progressSubject.asObservable(),
      {
        isCancelOperationAvailable: true,
        cancelOperation: () => {
          cancelled = true;
          console.log('Wait job task cancelled');
          progressDialog.close();
        },
        width: 500
      });

    while (true) {
      const jobDto = await this.botService.getJobStatus(jobId);

      if (jobDto == null) {
        this.messageService.showError(this.t('jobNotFound', {operation}));
        break;
      }

      if (jobDto.status === 'Succeeded' || jobDto.status === 'Failed'
        || jobDto.status === 'Deleted' || cancelled) {
        progressDialog.close();
        if (jobDto.status === 'Succeeded') {
          return true;
        } else {
          const errorDetails = jobDto.errorMessage || jobDto.reason || this.t('unknownError');
          this.messageService.showErrorWithDetails(
            formatErrorDetails ? formatErrorDetails(errorDetails) : errorDetails, operation);
        }
        break;
      }

      const progressValue = new ProgressValue();
      progressValue.statusText = this.t('jobProgress', {status: jobDto.status ?? '<unknown>'});
      progressSubject.next(progressValue);

      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    return false;
  }
}
