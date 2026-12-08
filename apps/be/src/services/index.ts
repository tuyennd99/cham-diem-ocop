import { AdminAnalyticsService } from './admin-analytics.service';
import { AdminAssignmentsService } from './admin-assignments.service';
import { AdminCatalogsService } from './admin-catalogs.service';
import { AdminProductsService } from './admin-products.service';
import { AdminRolesService } from './admin-roles.service';
import { AdminScoringService } from './admin-scoring.service';
import { AdminUsersService } from './admin-users.service';
import { AuthService } from './auth.service';
import { EvaluationsService } from './evaluations.service';
import { HealthService } from './health.service';
import { PrintDataService } from './print-data.service';
import { PrintFontsService } from './print-fonts.service';
import { ProductsService } from './products.service';
import { RegistrationUnitsService } from './registration-units.service';

// RedisService is registered globally via RedisModule (src/modules/index.ts)
// so ThrottlerModule and application services share one singleton instance.
export { RedisService } from './redis.service';

export const appServices = [
  AdminAnalyticsService,
  AdminAssignmentsService,
  AdminCatalogsService,
  AdminProductsService,
  AdminRolesService,
  AdminScoringService,
  AdminUsersService,
  AuthService,
  EvaluationsService,
  HealthService,
  PrintDataService,
  PrintFontsService,
  ProductsService,
  RegistrationUnitsService,
];
