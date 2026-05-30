import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from "@nestjs/common";
import { InjectMetric } from "@willsoto/nestjs-prometheus";
import { Histogram } from "prom-client";
import { Observable } from "rxjs";
import { tap } from "rxjs/operators";

@Injectable()
export class MetricsInterceptor implements NestInterceptor {
  constructor(
    @InjectMetric("http_request_duration_seconds")
    private readonly histogram: Histogram,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const start = Date.now();
    const httpContext = context.switchToHttp();
    const request = httpContext.getRequest();
    const { method, url } = request;

    return next.handle().pipe(
      tap(() => {
        const response = httpContext.getResponse();
        const duration = (Date.now() - start) / 1000;

        this.histogram.observe(
          {
            method,
            route: url,
            status_code: response.statusCode,
          },
          duration,
        );
      }),
    );
  }
}
