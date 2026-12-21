import { Controller, Get, Res, Header } from '@nestjs/common';
import { Response } from 'express';
import { register } from './metrics.registry';
import { ApiExcludeEndpoint } from '@nestjs/swagger';

@Controller('metrics')
export class MetricsController {
  @Get()
  @ApiExcludeEndpoint()
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  async metrics(@Res() res: Response) {
    res.send(await register.metrics());
  }
}
