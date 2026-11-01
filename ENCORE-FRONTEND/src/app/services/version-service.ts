import { Service } from '@angular/core';

@Service()
export class VersionService {
    version: string = '1.0.0';

    getVersion(): string {
        return this.version;
    }
}
