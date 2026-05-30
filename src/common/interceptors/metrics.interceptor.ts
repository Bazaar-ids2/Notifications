import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from "@nestjs/common";
import { InjectMetric } from "@willsoto/nestjs-prometheus";
import { Histogram, Gauge } from "prom-client";
import { Observable } from "rxjs";
import { tap, finalize } from "rxjs/operators";

@Injectable()
export class MetricsInterceptor implements NestInterceptor {
  constructor(
    @InjectMetric("http_request_duration_seconds")
    private readonly histogram: Histogram,
    @InjectMetric("active_requests")
    private readonly activeRequests: Gauge,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const start = Date.now();
    const httpContext = context.switchToHttp();
    const request = httpContext.getRequest();
    const { method, url } = request;

    this.activeRequests.inc();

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
      finalize(() => {
        this.activeRequests.dec();
      }),
    );
  }
}
