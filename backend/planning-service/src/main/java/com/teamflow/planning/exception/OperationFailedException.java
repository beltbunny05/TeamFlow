package com.teamflow.planning.exception;

public class OperationFailedException extends RuntimeException {
    private final String errorCode;

    public OperationFailedException(String errorCode, String message) {
        super(message);
        this.errorCode = errorCode;
    }

    public String errorCode() { return errorCode; }
}
