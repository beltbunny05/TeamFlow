package com.teamflow.planning.client;

public class RemoteRevisionConflictException extends RuntimeException {
    public RemoteRevisionConflictException(String message, Throwable cause) {
        super(message, cause);
    }
}
