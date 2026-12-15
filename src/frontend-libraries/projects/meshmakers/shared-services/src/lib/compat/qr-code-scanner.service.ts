/**
 * Legacy QrCodeScannerService for backward compatibility.
 */
import {Injectable} from '@angular/core';

interface BarcodeDetectorResult {
  rawValue: string;
}

interface BarcodeDetectorInstance {
  detect(source: HTMLVideoElement): Promise<BarcodeDetectorResult[]>;
}

interface BarcodeDetectorConstructor {
  new (options: { formats: string[] }): BarcodeDetectorInstance;
  getSupportedFormats(): Promise<string[]>;
}

interface WindowWithBarcodeDetector {
  BarcodeDetector?: BarcodeDetectorConstructor;
}

@Injectable()
export class QrCodeScannerService {
  private stream: MediaStream | null = null;

  async isSupported(): Promise<boolean> {
    const BarcodeDetectorClass = (window as unknown as WindowWithBarcodeDetector).BarcodeDetector;
    return !!BarcodeDetectorClass &&
      await BarcodeDetectorClass.getSupportedFormats().then(
        (formats: string[]) => formats.includes('qr_code')
      );
  }

  async scan(video: HTMLVideoElement): Promise<string> {
    const BarcodeDetectorClass = (window as unknown as WindowWithBarcodeDetector).BarcodeDetector;
    if (!BarcodeDetectorClass) {
      throw new Error('BarcodeDetector is not supported'); // i18n-raw-ok: developer-facing capability error
    }
    const detector = new BarcodeDetectorClass({formats: ['qr_code']});

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {facingMode: 'environment'}
      });

      video.srcObject = this.stream;
      await video.play();

      return new Promise((resolve, reject) => {
        const detectLoop = async () => {
          try {
            const barcodes = await detector.detect(video);
            if (barcodes.length > 0) {
              this.stop();
              resolve(barcodes[0].rawValue);
              return;
            }
          } catch (err) {
            this.stop();
            reject(err);
            return;
          }
          requestAnimationFrame(detectLoop);
        };
        detectLoop();
      });
    } catch (err) {
      this.stop();
      throw err;
    }
  }

  stop(): void {
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
  }
}
