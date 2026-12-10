package com.teamflow.planning.client;

public class RemoteDependencyException extends RuntimeException {
    public RemoteDependencyException(String message) {
        super(message);
    }

    public RemoteDependencyException(String message, Throwable cause) {
        super(message, cause);
    }
}
