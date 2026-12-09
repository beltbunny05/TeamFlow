package com.teamflow.planning;

import com.teamflow.planning.client.RemoteDependencyException;
import com.teamflow.planning.client.TeamClient;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;

import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.util.UUID;
import java.util.concurrent.Executors;

import static org.junit.jupiter.api.Assertions.assertThrows;

class RemoteClientTimeoutTest {
    @Test
    void reportsControlledRemoteReadTimeoutAsDependencyFailure() throws Exception {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/employees", exchange -> {
            try { Thread.sleep(250); } catch (InterruptedException interrupted) { Thread.currentThread().interrupt(); }
            byte[] response = "[]".getBytes();
            exchange.sendResponseHeaders(200, response.length);
            try (OutputStream output = exchange.getResponseBody()) { output.write(response); }
        });
        server.setExecutor(Executors.newSingleThreadExecutor());
        server.start();
        try {
            TeamClient client = new TeamClient("http://127.0.0.1:" + server.getAddress().getPort(), 100, 50);
            assertThrows(RemoteDependencyException.class,
                    () -> client.unavailability(UUID.randomUUID(), UUID.randomUUID()));
        } finally {
            server.stop(0);
        }
    }
}
