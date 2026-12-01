<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

function respond(int $status, array $body): never
{
    http_response_code($status);
    echo json_encode($body, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
if ($path !== '/api/shop/catalog') {
    respond(404, ['error' => 'NOT_FOUND']);
}
if (!in_array($_SERVER['REQUEST_METHOD'] ?? '', ['GET', 'HEAD'], true)) {
    header('Allow: GET, HEAD');
    respond(405, ['error' => 'METHOD_NOT_ALLOWED']);
}

$stage = 'configuration';
try {
    $production = getenv('NODE_ENV') === 'production';
    $url = getenv('CATALOG_DATABASE_URL') ?: ($production ? '' : getenv('DATABASE_URL'));
    $parts = parse_url($url ?: '');
    if (!$parts || !in_array($parts['scheme'] ?? '', ['postgres', 'postgresql'], true)) {
        throw new RuntimeException('Missing database configuration');
    }
    parse_str($parts['query'] ?? '', $options);
    $host = $parts['host'] ?? '';
    $database = rawurldecode(ltrim($parts['path'] ?? '', '/'));
    // DSN values cannot introduce additional connection parameters.
    if (!preg_match('/^[a-zA-Z0-9.:-]+$/D', $host) || !preg_match('/^[a-zA-Z0-9_-]+$/D', $database)) {
        throw new RuntimeException('Invalid database configuration');
    }
    $ssl = $production ? 'verify-full' : ($options['sslmode'] ?? 'disable');
    if (!in_array($ssl, ['disable', 'require', 'verify-full'], true)) {
        throw new RuntimeException('Invalid TLS mode');
    }
    $dsn = sprintf('pgsql:host=%s;port=%d;dbname=%s;sslmode=%s;connect_timeout=5',
        $host, (int) ($parts['port'] ?? 5432), $database, $ssl);
    if ($production) {
        // libpq verifies the provider certificate against the container's system roots.
        $dsn .= ';sslrootcert=' . (getenv('DATABASE_SSL_CA_FILE') ?: '/etc/ssl/certs/ca-certificates.crt');
    }
    $stage = 'connect';
    $db = new PDO($dsn, rawurldecode($parts['user'] ?? ''), rawurldecode($parts['pass'] ?? ''), [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_EMULATE_PREPARES => false,
        // One-shot parameterized queries avoid named-statement DEALLOCATE across
        // PgBouncer transaction pools (including Neon with libpq 15).
        Pdo\Pgsql::ATTR_DISABLE_PREPARES => true,
        PDO::ATTR_PERSISTENT => false,
    ]);
    $stage = 'transaction';
    $db->beginTransaction();
    $db->exec('SET TRANSACTION READ ONLY');
    $db->exec("SET LOCAL statement_timeout = '3000ms'");
    if ($production) {
        $stage = 'privileges';
        $privileges = $db->query("SELECT rolsuper OR rolcreaterole OR rolcreatedb OR has_table_privilege(current_user,'public.users','SELECT') OR has_table_privilege(current_user,'public.shop_products','INSERT,UPDATE,DELETE') AS excessive FROM pg_roles WHERE rolname=current_user")->fetch(PDO::FETCH_ASSOC);
        if (!$privileges || in_array($privileges['excessive'], [true, 1, '1', 't'], true)) {
            throw new RuntimeException('Catalog requires a restricted database principal');
        }
    }
    $stage = 'catalog';
    $rows = $db->query('SELECT id, category, price, name, description, image, game FROM public.shop_products WHERE active ORDER BY sort_order, id LIMIT 1001')->fetchAll(PDO::FETCH_ASSOC);
    if (count($rows) > 1000) {
        throw new RuntimeException('Catalog exceeds response limit');
    }
    $stage = 'serialize';
    $products = array_map(static function (array $row): array {
        $row['price'] = (int) $row['price'];
        $row['name'] = json_decode($row['name'], true, 512, JSON_THROW_ON_ERROR);
        $row['description'] = json_decode($row['description'], true, 512, JSON_THROW_ON_ERROR);
        if ($row['game'] === '') {
            unset($row['game']);
        }
        return $row;
    }, $rows);
    $db->commit();
    respond(200, ['products' => $products]);
} catch (Throwable $error) {
    // Never return or log PDO messages, connection URLs, credentials or SQL contents.
    // Emit only a fixed diagnostic category, never the exception message itself.
    $message = strtolower($error->getMessage());
    $reason = match (true) {
        str_contains($message, 'password authentication failed') => 'authentication',
        str_contains($message, 'certificate') || str_contains($message, 'ssl') => 'tls',
        str_contains($message, 'timeout') => 'timeout',
        str_contains($message, 'permission denied') => 'permissions',
        str_contains($message, 'restricted database principal') => 'principal',
        str_contains($message, 'configuration') => 'configuration',
        default => 'query',
    };
    $code = (string) $error->getCode();
    $code = preg_match('/^[A-Z0-9]{5}$/D', $code) ? $code : 'none';
    error_log('Catalog database operation failed: ' . $reason . ' stage=' . $stage . ' code=' . $code . ' type=' . get_class($error));
    respond(503, ['error' => 'CATALOG_UNAVAILABLE']);
}

