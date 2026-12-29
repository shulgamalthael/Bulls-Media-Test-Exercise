import { Module } from '@nestjs/common';
import { HttpMlClient } from './http-ml-client';
import { MlClient } from './ml-client';

@Module({ providers: [{ provide: MlClient, useClass: HttpMlClient }], exports: [MlClient] })
export class MlModule {}
