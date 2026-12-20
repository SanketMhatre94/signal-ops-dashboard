import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.concurrent.Executors;

// Single-file launcher. Run from the project root with JDK 21.
public class Signal {
    private record Asset(String type, byte[] bytes) {
        static Asset load(String type, String path) throws IOException {
            return new Asset(type, Files.readAllBytes(Path.of(path)));
        }
    }

    public static void main(String[] args) throws IOException {
        int port = Integer.parseInt(System.getenv().getOrDefault("PORT", "3000"));
        var routes = Map.of(
            "/", Asset.load("text/html", "public/index.html"),
            "/style.css", Asset.load("text/css", "public/style.css"),
            "/mark.svg", Asset.load("image/svg+xml", "public/mark.svg"),
            "/app.js", Asset.load("text/javascript", "public/app.js"),
            "/clean.js", Asset.load("text/javascript", "public/clean.js"),
            "/chart.js", Asset.load("text/javascript", "public/chart.js"),
            "/metrics.js", Asset.load("text/javascript", "public/metrics.js"),
            "/api/usage", Asset.load("application/json", "data/service-usage.json")
        );
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", port), 0);
        server.setExecutor(Executors.newVirtualThreadPerTaskExecutor());
        server.createContext("/", exchange -> respond(exchange, routes.get(exchange.getRequestURI().getPath())));
        server.start();
        System.out.println("Signal is running at http://127.0.0.1:" + server.getAddress().getPort());
    }

    private static void respond(HttpExchange request, Asset asset) throws IOException {
        try (request) {
            var headers = request.getResponseHeaders();
            if (!"GET".equals(request.getRequestMethod()) && !"HEAD".equals(request.getRequestMethod())) {
                headers.set("Allow", "GET, HEAD");
                request.sendResponseHeaders(405, -1);
                return;
            }
            if (asset == null) {
                request.sendResponseHeaders(404, -1);
                return;
            }
            headers.set("Content-Type", asset.type() + "; charset=utf-8");
            headers.set("X-Content-Type-Options", "nosniff");
            headers.set("Cache-Control", "no-cache");
            int length = asset.bytes().length;
            if ("HEAD".equals(request.getRequestMethod())) {
                headers.set("Content-Length", Integer.toString(length));
                request.sendResponseHeaders(200, -1);
                return;
            }
            request.sendResponseHeaders(200, length);
            request.getResponseBody().write(asset.bytes());
        }
    }
}
