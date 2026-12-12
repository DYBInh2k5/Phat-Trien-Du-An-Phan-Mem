SHELL := /bin/bash
.DEFAULT_GOAL := help

# Integration test cần Postgres LOCAL có quyền CREATE DATABASE (mỗi file test tự tạo DB tạm).
TEST_DATABASE_URL ?= postgres://htqllh:htqllh_dev@localhost:5432/postgres
export TEST_DATABASE_URL

.PHONY: help install up down logs db-migrate db-status db-setup db-reset seed seed-demo dev start check check-fix \
	test test-unit test-integration coverage audit openapi postman postman-run verify clean

help: ## Liệt kê các lệnh
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-18s\033[0m %s\n", $$1, $$2}'

install: ## Cài dependencies đúng lockfile
	npm ci

up: ## Bật Postgres local (docker compose)
	docker compose up -d

down: ## Tắt docker compose
	docker compose down

logs: ## Xem log docker compose
	docker compose logs -f

db-migrate: ## Áp migration chưa chạy (Neon: dùng DIRECT_DATABASE_URL)
	npm run db:migrate

db-status: ## Trạng thái migration
	npm run db:migrate:status

db-setup: ## Migrate + seed demo
	npm run db:setup

db-reset: ## XÓA SẠCH database dev (hỏi lại, chặn production)
	npm run db:reset

seed: ## Seed tài khoản ADMIN
	npm run seed

seed-demo: ## Seed ADMIN + dữ liệu demo (BGH, GV, HS, PH)
	npm run seed:demo

dev: ## Chạy server (watch)
	npm run dev

start: ## Chạy server
	npm start

check: ## Biome lint + format (không sửa)
	npm run ci:check

check-fix: ## Biome tự sửa
	npm run check:fix

test: ## Toàn bộ test
	npm test

test-unit: ## Unit test (không cần DB)
	npm run test:unit

test-integration: ## Integration test (cần TEST_DATABASE_URL)
	npm run test:integration

coverage: ## Coverage + HTML (coverage/index.html)
	npm run test:coverage

audit: ## Kiểm tra CVE (npm audit)
	npm run audit

openapi: ## Xuất docs/openapi.json
	npm run openapi

postman: ## Sinh lại Postman collection từ route
	npm run postman

postman-run: ## Chạy Postman collection bằng newman (server phải đang chạy)
	npm run postman:run

verify: ## Biome + audit + coverage (giống CI sau này)
	npm run verify

clean: ## Xoá coverage/
	rm -rf coverage
